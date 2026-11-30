import { putFiles, putSession } from './db';
import { isRecordForFile, makeFileKey, type EnumeratedFile } from './fs';
import { HashingWorker } from './hash-client';
import type { FileRecord, ScanSession } from './types';

export interface ScanProgress {
  session: ScanSession;
  message: string;
}

export interface ScanCallbacks {
  onProgress: (progress: ScanProgress) => void;
  onWorkerState?: (active: boolean) => void;
  onHashComplete?: (kind: 'sample' | 'full') => void;
}

const SAMPLE_BYTES = 128 * 1024;
const FULL_BUFFER_BYTES = 1024 * 1024;
const WRITE_BATCH_SIZE = 32;

function blankRecord(sessionId: string, file: EnumeratedFile, fileObject?: File): FileRecord {
  return {
    key: makeFileKey(sessionId, file.rootKey, file.relativePath),
    sessionId,
    rootKey: file.rootKey,
    rootName: file.rootName,
    relativePath: file.relativePath,
    displayPath: file.displayPath,
    name: file.name,
    size: fileObject?.size ?? 0,
    lastModified: fileObject?.lastModified ?? 0,
    chunkDigest: null,
    fullDigest: null,
    status: 'ok',
    error: null,
    modifiedAtStage: null,
    stage1Complete: false,
    stage2Complete: false,
  };
}

function markModified(record: FileRecord, stage: 'stage1' | 'stage2', detail: string): void {
  record.status = 'modified';
  record.modifiedAtStage = stage;
  record.error = detail;
  record.chunkDigest = null;
  record.fullDigest = null;
  record.stage1Complete = true;
  record.stage2Complete = true;
}

function markReadFailure(record: FileRecord, error: unknown): void {
  record.status = 'read-error';
  record.error = error instanceof Error ? error.message : String(error);
  record.chunkDigest = null;
  record.fullDigest = null;
  record.stage1Complete = true;
  record.stage2Complete = true;
}

function stageOneCandidates(records: FileRecord[]): FileRecord[] {
  const groups = new Map<string, FileRecord[]>();
  for (const record of records) {
    if (record.status !== 'ok' || !record.chunkDigest || !record.stage1Complete) continue;
    const key = `${record.size}:${record.chunkDigest}`;
    const group = groups.get(key);
    if (group) group.push(record);
    else groups.set(key, [record]);
  }
  return [...groups.values()].filter((group) => group.length > 1).flat();
}

function sameNameCandidates(records: FileRecord[]): FileRecord[] {
  const groups = new Map<string, FileRecord[]>();
  for (const record of records) {
    if (record.status !== 'ok' || !record.stage1Complete) continue;
    const group = groups.get(record.name);
    if (group) group.push(record);
    else groups.set(record.name, [record]);
  }
  return [...groups.values()].filter((group) => group.length > 1).flat();
}

function stageTwoCandidateKeys(records: FileRecord[]): Set<string> {
  return new Set(
    [...stageOneCandidates(records), ...sameNameCandidates(records)].map((record) => record.key),
  );
}

export class AuditScanner {
  private worker: HashingWorker | null = null;
  private dirty = new Map<string, FileRecord>();
  private pauseRequested = false;
  private running = false;
  private lastWrite = 0;
  private records = new Map<string, FileRecord>();

  constructor(
    private session: ScanSession,
    private files: EnumeratedFile[],
    existingRecords: FileRecord[],
    private callbacks: ScanCallbacks,
  ) {
    for (const record of existingRecords) this.records.set(record.key, record);
  }

  pause(): void {
    if (!this.running) return;
    this.pauseRequested = true;
    this.session.phase = 'paused';
    this.session.updatedAt = Date.now();
    void putSession(this.session);
    this.worker?.terminate();
    this.worker = null;
    this.callbacks.onWorkerState?.(false);
  }

  async start(): Promise<ScanSession> {
    if (this.running) throw new Error('扫描正在进行');
    this.running = true;
    this.pauseRequested = false;
    this.worker = new HashingWorker();
    this.callbacks.onWorkerState?.(true);

    try {
      await this.mergeFileCatalog();
      this.recount();
      if (!this.session.stage1Complete) await this.runStageOne();
      if (!this.pauseRequested && this.session.stage1Complete && !this.session.stage2Complete) {
        await this.runStageTwo();
      }
      if (!this.pauseRequested && this.session.stage2Complete) {
        await this.verifyFinalMetadata();
        if (!this.pauseRequested) {
          this.session.phase = 'complete';
          this.session.lastError = null;
        } else {
          this.session.phase = 'paused';
        }
      } else if (this.pauseRequested) {
        this.session.phase = 'paused';
      }
    } catch (error) {
      this.session.phase = 'paused';
      this.session.lastError = error instanceof Error ? error.message : String(error);
    } finally {
      await this.flush(true);
      this.worker?.terminate();
      this.worker = null;
      this.callbacks.onWorkerState?.(false);
      this.running = false;
    }

    this.emit(this.pauseRequested ? '扫描已暂停，摘要已保存' : '审计扫描结束');
    return this.session;
  }

  private async mergeFileCatalog(): Promise<void> {
    const currentKeys = new Set<string>();
    for (const file of this.files) {
      const key = makeFileKey(this.session.id, file.rootKey, file.relativePath);
      currentKeys.add(key);
      const existing = this.records.get(key);
      if (!existing) {
        const record = blankRecord(this.session.id, file);
        this.records.set(key, record);
        this.touch(record);
        continue;
      }

      existing.rootName = file.rootName;
      existing.displayPath = file.displayPath;
      existing.name = file.name;
      try {
        const fileObject = await file.handle.getFile();
        if (existing.stage1Complete && !isRecordForFile(existing, fileObject)) {
          if (existing.status !== 'modified') {
            markModified(existing, existing.stage2Complete ? 'stage2' : 'stage1', '暂停期间文件发生变化');
          }
        }
        if (existing.status === 'read-error' || existing.status === 'missing') {
          existing.status = 'ok';
          existing.error = null;
          existing.stage1Complete = false;
          existing.stage2Complete = false;
          existing.chunkDigest = null;
          existing.fullDigest = null;
        }
        existing.size = fileObject.size;
        existing.lastModified = fileObject.lastModified;
      } catch {
        markReadFailure(existing, new Error('文件不可读取或已被移除'));
      }
      this.touch(existing);
    }

    for (const record of this.records.values()) {
      if (!currentKeys.has(record.key) && record.status !== 'missing') {
        record.status = 'missing';
        record.error = '文件已从所选目录中移除';
        record.chunkDigest = null;
        record.fullDigest = null;
        record.stage1Complete = true;
        record.stage2Complete = true;
        this.touch(record);
      }
    }
    await this.flush(true);
  }

  private recount(): void {
    const all = [...this.records.values()];
    this.session.totalFiles = all.length;
    this.session.stage1Processed = all.filter((record) => record.stage1Complete).length;
    this.session.stage2Processed = all.filter((record) => record.stage2Complete).length;
    this.session.filesChanged = all.filter((record) => record.status === 'modified').length;
    this.session.readErrors = all.filter(
      (record) => record.status === 'read-error' || record.status === 'missing',
    ).length;
    this.session.updatedAt = Date.now();
  }

  private async runStageOne(): Promise<void> {
    const ordered = [...this.files];
    for (let index = 0; index < ordered.length; index += 1) {
      if (this.pauseRequested) break;
      const file = ordered[index];
      const key = makeFileKey(this.session.id, file.rootKey, file.relativePath);
      const record = this.records.get(key);
      if (!record || record.stage1Complete || record.status !== 'ok') continue;
      await this.processStageOneFile(file, record);
      if (record.stage1Complete) this.session.stage1Processed += 1;
      this.session.updatedAt = Date.now();
      await this.maybeFlush();
      this.emit(`阶段 1/2 · 分块摘要 · ${Math.min(index + 1, ordered.length)} / ${ordered.length}`);
    }

    await this.flush(true);
    if (!this.pauseRequested) {
      this.session.stage1Complete = true;
      this.session.phase = 'stage2';
      this.recount();
      await this.persistSession();
    }
  }

  private async processStageOneFile(file: EnumeratedFile, record: FileRecord): Promise<void> {
    let before: File;
    try {
      before = await file.handle.getFile();
    } catch (error) {
      markReadFailure(record, error);
      this.touch(record);
      return;
    }

    record.size = before.size;
    record.lastModified = before.lastModified;
    try {
      const digest = await this.worker!.hashSample(before, SAMPLE_BYTES);
      if (this.pauseRequested) return;
      const after = await file.handle.getFile();
      if (!isRecordForFile(record, after) || after.size !== before.size) {
        markModified(record, 'stage1', '阶段一读取期间文件被修改');
      } else {
        record.chunkDigest = digest;
        record.stage1Complete = true;
        record.status = 'ok';
        record.error = null;
        this.callbacks.onHashComplete?.('sample');
      }
    } catch (error) {
      if (this.pauseRequested) return;
      markReadFailure(record, error);
    }
    this.touch(record);
  }

  private async runStageTwo(): Promise<void> {
    const all = [...this.records.values()];
    const candidates = stageTwoCandidateKeys(all);
    const handles = new Map(
      this.files.map((file) => [`${file.rootKey}\u0000${file.relativePath}`, file]),
    );
    const pending = all.filter(
      (record) => candidates.has(record.key) && record.status === 'ok' && !record.stage2Complete,
    );
    this.session.stage2Total = all.filter((record) => candidates.has(record.key)).length;
    this.session.stage2Processed = all.filter(
      (record) => candidates.has(record.key) && record.stage2Complete,
    ).length;
    await this.persistSession();

    for (let index = 0; index < pending.length; index += 1) {
      if (this.pauseRequested) break;
      const record = pending[index];
      const file = handles.get(`${record.rootKey}\u0000${record.relativePath}`);
      if (!file) {
        record.status = 'missing';
        record.error = '全文件校验时文件已不存在';
        record.chunkDigest = null;
        record.stage2Complete = true;
        this.touch(record);
        continue;
      }

      await this.processStageTwoFile(file, record);
      if (record.stage2Complete) this.session.stage2Processed += 1;
      await this.maybeFlush();
      this.emit(`阶段 2/2 · 完整 SHA-256 · ${index + 1} / ${pending.length}`);
    }

    const remaining = [...this.records.values()].filter(
      (record) => candidates.has(record.key) && !record.stage2Complete,
    );
    await this.flush(true);
    if (!this.pauseRequested && remaining.length === 0) {
      this.session.stage2Complete = true;
      this.session.phase = 'complete';
      this.recount();
      await this.persistSession();
    }
  }

  private async processStageTwoFile(file: EnumeratedFile, record: FileRecord): Promise<void> {
    let before: File;
    try {
      before = await file.handle.getFile();
    } catch (error) {
      markReadFailure(record, error);
      this.touch(record);
      return;
    }

    if (!isRecordForFile(record, before)) {
      markModified(record, 'stage2', '阶段二开始前文件已变化，旧摘要已作废');
      this.touch(record);
      return;
    }

    try {
      const digest = await this.worker!.hashFull(before, FULL_BUFFER_BYTES);
      if (this.pauseRequested) return;
      const after = await file.handle.getFile();
      if (!isRecordForFile(record, after) || after.size !== before.size) {
        markModified(record, 'stage2', '全文件读取期间文件被修改');
      } else {
        record.fullDigest = digest;
        record.stage2Complete = true;
        record.status = 'ok';
        record.error = null;
        this.callbacks.onHashComplete?.('full');
      }
    } catch (error) {
      if (this.pauseRequested) return;
      markReadFailure(record, error);
    }
    this.touch(record);
  }

  private async verifyFinalMetadata(): Promise<void> {
    const checks = [...this.records.values()].filter(
      (record) => record.status === 'ok' && record.stage1Complete,
    );
    const handles = new Map(
      this.files.map((file) => [`${file.rootKey}\u0000${file.relativePath}`, file.handle]),
    );
    for (let index = 0; index < checks.length; index += 1) {
      if (this.pauseRequested) return;
      const record = checks[index];
      const handle = handles.get(`${record.rootKey}\u0000${record.relativePath}`);
      if (!handle) continue;
      try {
        const file = await handle.getFile();
        if (!isRecordForFile(record, file)) {
          markModified(record, 'stage2', '扫描结束复核发现文件已变化');
          this.touch(record);
        }
      } catch {
        markReadFailure(record, new Error('扫描结束复核时文件不可读取'));
        this.touch(record);
      }
      if (index % 64 === 0) {
        this.emit(`复核文件元数据 · ${index + 1} / ${checks.length}`);
        await this.maybeFlush();
      }
    }
    await this.flush(true);
  }

  private touch(record: FileRecord): void {
    this.records.set(record.key, record);
    this.dirty.set(record.key, record);
  }

  private async maybeFlush(): Promise<void> {
    if (this.dirty.size >= WRITE_BATCH_SIZE || Date.now() - this.lastWrite > 600) {
      await this.flush(false);
    }
  }

  private async flush(force: boolean): Promise<void> {
    if (this.dirty.size === 0 && !force) return;
    const records = [...this.dirty.values()];
    if (records.length > 0) await putFiles(records);
    this.dirty.clear();
    this.lastWrite = Date.now();
    this.recount();
    await this.persistSession();
  }

  private async persistSession(): Promise<void> {
    this.session.updatedAt = Date.now();
    await putSession(this.session);
  }

  private emit(message: string): void {
    this.callbacks.onProgress({ session: { ...this.session }, message });
  }
}
