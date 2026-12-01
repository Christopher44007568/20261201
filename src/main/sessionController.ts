import { restoreCheckpoint } from '../core/repair';
import type {
  Checkpoint,
  DetectorState,
  ProgressInfo,
  RepairRecord,
} from '../core/types';
import {
  deleteSession,
  loadSession,
  saveSession,
  type StoredSession,
} from './storage';
import type { DataSource, WorkerRequest, WorkerResponse } from '../worker/protocol';
import StreamWorker from '../worker/stream.worker.ts?worker';

export interface ControllerCallbacks {
  onProgress: (progress: ProgressInfo) => void;
  onCheckpoint: (checkpoint: Checkpoint) => void;
  onRepair: (record: RepairRecord) => void;
  onDone: (state: DetectorState) => void;
  onCanceled: (state: DetectorState) => void;
  onError: (message: string) => void;
  /** Worker 被终止（资源释放）或重建时通知 UI 更新状态 */
  onWorkerState: (alive: boolean) => void;
}

export class SessionController {
  private worker: Worker | null = null;
  private session: StoredSession | null = null;
  private readonly callbacks: ControllerCallbacks;
  private fileBlob: Blob | null = null;

  constructor(callbacks: ControllerCallbacks) {
    this.callbacks = callbacks;
  }

  get current(): StoredSession | null {
    return this.session;
  }

  get workerAlive(): boolean {
    return this.worker !== null;
  }

  /** 创建新会话并启动处理（resumeState 非空时为断点恢复） */
  async start(
    name: string,
    source: DataSource,
    resume: { state: DetectorState; line: number; bytes: number } | null,
    fileBlob?: Blob,
  ): Promise<string> {
    this.session = {
      id: `session_${Date.now().toString(36)}_${Math.random()
        .toString(36)
        .slice(2, 8)}`,
      name,
      source,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      state: resume?.state ?? freshStateShape(),
      checkpoints: [],
      repairs: [],
      status: 'running',
    };
    this.fileBlob = fileBlob ?? null;
    this.spawnWorker();

    const startRequest: WorkerRequest = {
      type: 'start',
      sessionId: this.session.id,
      source,
      resumeFromLine: resume?.line ?? 0,
      resumeState: resume?.state ?? null,
      resumeBytes: resume?.bytes ?? 0,
      fileBlob: source.kind === 'file' ? fileBlob : undefined,
    };
    this.worker!.postMessage(startRequest);
    await saveSession(this.session);
    return this.session.id;
  }

  /**
   * 取消任务：先请求协作取消，再 terminate 强制释放 Worker。
   * terminate 是规范保证的同步释放，Worker 内所有资源（位图、解析缓冲）
   * 随线程销毁被 GC；随后 worker 置空，可通过 resume() 重新创建。
   */
  cancel(): void {
    if (!this.worker || !this.session) return;
    const worker = this.worker;
    const sessionId = this.session.id;
    try {
      worker.postMessage({ type: 'cancel', sessionId } satisfies WorkerRequest);
    } catch {
      // 队列已关闭时忽略，terminate 仍会生效
    }
    worker.terminate();
    this.worker = null;
    this.callbacks.onWorkerState(false);
    if (this.session) {
      this.session.status = 'canceled';
      void saveSession(this.session);
    }
    this.callbacks.onCanceled(this.session.state);
  }

  /** 从持久化状态恢复并继续处理，不重读已处理部分（synthetic 按行号重建） */
  async resume(fileBlob?: Blob): Promise<void> {
    if (!this.session) throw new Error('没有可恢复的会话');
    if (this.worker) throw new Error('任务仍在运行，无需恢复');
    if (this.session.status === 'done') {
      throw new Error('该会话已处理完成，无需恢复');
    }
    if (
      this.session.source.kind === 'file' &&
      !fileBlob &&
      !this.fileBlob
    ) {
      throw new Error('文件模式恢复需要重新提供原始 NDJSON 文件');
    }
    const session = this.session;
    session.status = 'running';
    this.fileBlob = fileBlob ?? this.fileBlob;
    this.spawnWorker();
    const request: WorkerRequest = {
      type: 'start',
      sessionId: session.id,
      source: session.source,
      resumeFromLine: session.state.line,
      resumeState: session.state,
      resumeBytes: session.state.bytes,
      fileBlob: session.source.kind === 'file' ? this.fileBlob ?? undefined : undefined,
    };
    this.worker!.postMessage(request);
    await saveSession(session);
  }

  async createCheckpoint(label: string): Promise<void> {
    this.ensureWorker();
    this.worker!.postMessage({
      type: 'checkpoint',
      sessionId: this.session!.id,
      label,
      repairsApplied: this.session!.repairs.length,
    } satisfies WorkerRequest);
  }

  async insertPlaceholder(seq: number): Promise<void> {
    this.ensureWorker();
    this.worker!.postMessage({
      type: 'repair',
      sessionId: this.session!.id,
      repair: { kind: 'placeholder', seq },
    } satisfies WorkerRequest);
  }

  async reorderRange(startSeq: number, orderedSeqs: number[]): Promise<void> {
    this.ensureWorker();
    this.worker!.postMessage({
      type: 'repair',
      sessionId: this.session!.id,
      repair: { kind: 'reorder', startSeq, orderedSeqs },
    } satisfies WorkerRequest);
  }

  /** 从断点截取：回退检测状态，并丢弃断点之后的修复记录 */
  truncateToCheckpoint(checkpointId: string): void {
    if (!this.session) return;
    const checkpoint = this.session.checkpoints.find(
      (item) => item.id === checkpointId,
    );
    if (!checkpoint) throw new Error('断点不存在');
    this.session.state = restoreCheckpoint(checkpoint);
    this.session.repairs = this.session.repairs.slice(
      0,
      checkpoint.repairsApplied,
    );
    this.session.status = 'canceled';
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
      this.callbacks.onWorkerState(false);
    }
    void saveSession(this.session);
    this.callbacks.onCanceled(this.session.state);
  }

  async load(id: string): Promise<StoredSession> {
    const session = await loadSession(id);
    if (!session) throw new Error('会话不存在或已被删除');
    this.session = session;
    return session;
  }

  async destroy(): Promise<void> {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
      this.callbacks.onWorkerState(false);
    }
    if (this.session) {
      await deleteSession(this.session.id);
      this.session = null;
    }
  }

  private spawnWorker(): void {
    const worker = new StreamWorker();
    this.worker = worker;
    this.callbacks.onWorkerState(true);
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      void this.handleMessage(event.data);
    };
    worker.onerror = (event) => {
      this.callbacks.onError(event.message || 'Worker 发生未知错误');
    };
  }

  private async handleMessage(message: WorkerResponse): Promise<void> {
    if (!this.session || message.sessionId !== this.session.id) return;
    switch (message.type) {
      case 'progress':
        this.session.state = message.progress.state;
        this.callbacks.onProgress(message.progress);
        await this.persistThrottled();
        break;
      case 'checkpoint':
        this.session.checkpoints.push(message.checkpoint);
        this.callbacks.onCheckpoint(message.checkpoint);
        await saveSession(this.session);
        break;
      case 'repair':
        this.session.repairs.push(message.record);
        this.callbacks.onRepair(message.record);
        await saveSession(this.session);
        break;
      case 'done':
        this.session.state = message.state;
        this.session.status = 'done';
        this.callbacks.onDone(message.state);
        await saveSession(this.session);
        this.worker = null;
        this.callbacks.onWorkerState(false);
        break;
      case 'canceled':
        this.session.state = message.state;
        this.session.status = 'canceled';
        this.callbacks.onCanceled(message.state);
        await saveSession(this.session);
        break;
      case 'error':
        this.callbacks.onError(message.message);
        break;
    }
  }

  private persistTimer: ReturnType<typeof setTimeout> | null = null;

  private persistThrottled(): Promise<void> {
    if (this.persistTimer) return Promise.resolve();
    return new Promise((resolve) => {
      this.persistTimer = setTimeout(() => {
        this.persistTimer = null;
        if (this.session) void saveSession(this.session).then(resolve);
        else resolve();
      }, 400);
    });
  }

  private ensureWorker(): void {
    if (!this.worker) throw new Error('Worker 未运行，请先恢复任务');
  }
}

function freshStateShape(): DetectorState {
  return {
    lastSeq: 0,
    maxSeq: 0,
    line: 0,
    bytes: 0,
    seen: { pages: {}, seenCount: 0 },
    counts: {
      total: 0,
      accepted: 0,
      gap: 0,
      duplicate: 0,
      outOfOrder: 0,
      placeholders: 0,
      malformed: 0,
    },
    samples: [],
    sampleOverflow: { gap: false, duplicate: false, out_of_order: false },
  };
}

