import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EnumeratedFile } from './fs';
import type { FileRecord, ScanSession } from './types';

const state = vi.hoisted(() => ({
  sampleCalls: [] as string[],
  fullCalls: [] as string[],
  terminated: 0,
  onSample: null as null | ((name: string) => void),
  onFull: null as null | ((name: string) => void),
  stored: new Map<string, FileRecord>(),
}));

vi.mock('./db', () => ({
  putSession: vi.fn(async () => undefined),
  putFiles: vi.fn(async (records: FileRecord[]) => {
    for (const record of records) state.stored.set(record.key, { ...record });
  }),
}));

vi.mock('./hash-client', () => ({
  HashingWorker: class {
    async hashSample(file: File): Promise<string> {
      state.sampleCalls.push(file.name);
      state.onSample?.(file.name);
      return `sample:${await file.text()}`;
    }

    async hashFull(file: File): Promise<string> {
      state.fullCalls.push(file.name);
      state.onFull?.(file.name);
      return `full:${await file.text()}`;
    }

    terminate(): void {
      state.terminated += 1;
    }
  },
}));

import { AuditScanner } from './scanner';

function fakeFileHandle(name: string, content: string, lastModified = 1_700_000_000_000) {
  let currentContent = content;
  let currentModified = lastModified;
  const handle = {
    kind: 'file' as const,
    name,
    async getFile(): Promise<File> {
      return new File([currentContent], name, { lastModified: currentModified });
    },
    setContent(nextContent: string, nextModified = currentModified + 1) {
      currentContent = nextContent;
      currentModified = nextModified;
    },
  };
  return handle;
}

function enumerated(
  rootKey: string,
  relativePath: string,
  handle: ReturnType<typeof fakeFileHandle>,
): EnumeratedFile {
  return {
    rootKey,
    rootName: rootKey,
    relativePath,
    displayPath: `${rootKey}/${relativePath}`,
    name: handle.name,
    handle: handle as unknown as FileSystemFileHandle,
  };
}

function session(): ScanSession {
  return {
    id: 'scan-session',
    createdAt: 1,
    updatedAt: 1,
    roots: [],
    phase: 'stage1',
    stage1Complete: false,
    stage2Complete: false,
    totalFiles: 0,
    stage1Processed: 0,
    stage2Total: 0,
    stage2Processed: 0,
    filesChanged: 0,
    readErrors: 0,
    rules: {
      strategy: 'oldest',
      protectedExtensions: '',
      protectedPathFragments: '',
      minimumCandidateBytes: 0,
    },
    lastError: null,
  };
}

beforeEach(() => {
  state.sampleCalls = [];
  state.fullCalls = [];
  state.terminated = 0;
  state.onSample = null;
  state.onFull = null;
  state.stored.clear();
});

describe('AuditScanner', () => {
  it('暂停后保留已完成摘要，恢复时不再重复哈希', async () => {
    const handles = Array.from({ length: 10 }, (_, index) =>
      fakeFileHandle(`file-${index}.bin`, `content-${index}`),
    );
    const files = handles.map((handle) =>
      enumerated('root-a', handle.name, handle),
    );
    const firstSession = session();
    let firstScanner: AuditScanner;
    state.onSample = () => {
      if (state.sampleCalls.length === 3) firstScanner.pause();
    };
    firstScanner = new AuditScanner(firstSession, files, [], {
      onProgress: () => undefined,
      onWorkerState: () => undefined,
    });

    await firstScanner.start();
    expect(firstSession.phase).toBe('paused');
    expect(state.sampleCalls).toHaveLength(3);
    const completed = [...state.stored.values()].filter((record) => record.chunkDigest);
    expect(completed).toHaveLength(2);
    expect(state.terminated).toBeGreaterThan(0);

    state.sampleCalls = [];
    state.onSample = null;
    const resumed = new AuditScanner(
      firstSession,
      files,
      [...state.stored.values()].map((record) => ({ ...record })),
      { onProgress: () => undefined, onWorkerState: () => undefined },
    );
    await resumed.start();

    expect(state.sampleCalls).toEqual(
      Array.from({ length: 8 }, (_, index) => `file-${index + 2}.bin`),
    );
    expect(firstSession.stage1Complete).toBe(true);
    expect(firstSession.stage2Complete).toBe(true);
    expect(state.stored.size).toBe(10);
  });

  it('读取前后元数据变化时作废旧摘要并标为期间修改', async () => {
    const handle = fakeFileHandle('changing.bin', 'before');
    const file = enumerated('root-a', 'changing.bin', handle);
    state.onSample = () => handle.setContent('after');
    const activeStates: boolean[] = [];
    const scanner = new AuditScanner(session(), [file], [], {
      onProgress: () => undefined,
      onWorkerState: (active) => activeStates.push(active),
    });

    await scanner.start();
    const record = [...state.stored.values()].find((item) => item.name === 'changing.bin');
    expect(record?.status).toBe('modified');
    expect(record?.modifiedAtStage).toBe('stage1');
    expect(record?.chunkDigest).toBeNull();
    expect(record?.fullDigest).toBeNull();
    expect(activeStates).toEqual([true, false]);
  });

  it('阶段二读取期间发现变化时作废分块与全文件摘要', async () => {
    const left = fakeFileHandle('same.txt', 'same-content');
    const right = fakeFileHandle('same.txt', 'same-content');
    const files = [
      enumerated('root-a', 'same.txt', left),
      enumerated('root-b', 'same.txt', right),
    ];
    state.onFull = () => {
      if (state.fullCalls.length === 1) right.setContent('same-content-but-touched');
    };
    const scanner = new AuditScanner(session(), files, [], {
      onProgress: () => undefined,
      onWorkerState: () => undefined,
    });

    await scanner.start();
    const changed = [...state.stored.values()].find((record) => record.rootKey === 'root-b');
    expect(changed?.status).toBe('modified');
    expect(changed?.modifiedAtStage).toBe('stage2');
    expect(changed?.chunkDigest).toBeNull();
    expect(changed?.fullDigest).toBeNull();
  });
});
