import { describe, expect, it } from 'vitest';
import WorkerNode from 'web-worker';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Worker 生命周期集成测试：
 * 用 web-worker 在 Node 启动真实线程执行打包后的 src/worker/stream.worker.ts，
 * 验证 启动 -> 取消(terminate 释放) -> 重建 -> 断点恢复 全链路，
 * 并断言恢复后的最终计数与单次完整处理一致。
 * Worker 产物由 tests/workerBuild.setup.ts 在测试前构建到 .wbuild/。
 */

const workerUrl = new URL('../.wbuild/stream.worker.mjs', import.meta.url);
const workerFile = fileURLToPath(workerUrl);
type WorkerInstance = InstanceType<typeof WorkerNode>;

interface RawResponse {
  type: string;
  sessionId: string;
  progress?: { state: { line: number; counts: Record<string, number> } };
  state?: {
    line: number;
    counts: Record<string, number>;
    lastSeq: number;
    seen: { seenCount: number };
  };
  record?: { kind: string };
  message?: string;
}

function spawnWorker(): WorkerInstance {
  return new WorkerNode(workerFile, { type: 'module' });
}

function nextMessage(
  worker: WorkerInstance,
  predicate: (message: RawResponse) => boolean,
  timeoutMs = 120_000,
): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      worker.terminate();
      reject(new Error('等待 Worker 消息超时'));
    }, timeoutMs);
    worker.addEventListener('message', (event: { data: RawResponse }) => {
      if (predicate(event.data)) {
        clearTimeout(timer);
        resolve(event.data);
      }
    });
    worker.addEventListener('error', (event: ErrorEvent) => {
      clearTimeout(timer);
      reject(event.error ?? new Error(event.message));
    });
  });
}

function start(
  worker: WorkerInstance,
  sessionId: string,
  totalLines: number,
  resume: { line: number; state: unknown } | null,
): void {
  worker.postMessage({
    type: 'start',
    sessionId,
    source: { kind: 'synthetic', totalLines, seed: 7 },
    resumeFromLine: resume?.line ?? 0,
    resumeState: resume?.state ?? null,
    resumeBytes: 0,
  });
}

describe('Web Worker 生命周期（真实线程）', () => {
  it('Worker 产物已由 setup 构建', () => {
    expect(existsSync(workerFile)).toBe(true);
  });

  it('完整处理 20 万行合成流', async () => {
    const worker = spawnWorker();
    const sessionId = 'lifecycle-full';
    start(worker, sessionId, 200_000, null);
    const result = await nextMessage(
      worker,
      (message) => message.type === 'done' && message.sessionId === sessionId,
    );
    expect(result.state?.line).toBe(200_000);
    expect(result.state?.counts.total).toBe(200_000);
    worker.terminate();
  });

  it('取消时 terminate 释放 Worker，重建后从断点恢复且计数一致', async () => {
    const total = 200_000;
    const cancelAt = 80_000;

    // 参考：单次完整处理
    const referenceWorker = spawnWorker();
    start(referenceWorker, 'lifecycle-ref', total, null);
    const reference = await nextMessage(
      referenceWorker,
      (message) => message.type === 'done' && message.sessionId === 'lifecycle-ref',
    );
    referenceWorker.terminate();

    // 第一次 Worker：跑到取消点，捕获完整检测状态
    const firstWorker = spawnWorker();
    start(firstWorker, 'lifecycle-first', total, null);
    const checkpoint = await nextMessage(
      firstWorker,
      (message) =>
        message.type === 'progress' &&
        message.sessionId === 'lifecycle-first' &&
        (message.progress?.state.line ?? 0) >= cancelAt,
    );
    const checkpointState = checkpoint.progress!.state;
    expect(checkpointState.line).toBeGreaterThanOrEqual(cancelAt);

    // 模拟控制台取消：先发协作取消，再 terminate 同步释放线程
    firstWorker.postMessage({ type: 'cancel', sessionId: 'lifecycle-first' });
    firstWorker.terminate();

    // 重建全新 Worker，仅从断点状态恢复，不重读已处理的 8 万行
    const resumeWorker = spawnWorker();
    start(resumeWorker, 'lifecycle-resume', total, {
      line: checkpointState.line,
      state: checkpointState,
    });
    const resumed = await nextMessage(
      resumeWorker,
      (message) => message.type === 'done' && message.sessionId === 'lifecycle-resume',
    );
    resumeWorker.terminate();

    expect(resumed.state?.line).toBe(total);
    expect(resumed.state?.counts).toEqual(reference.state!.counts);
    expect(resumed.state?.lastSeq).toBe(reference.state!.lastSeq);
    expect(resumed.state?.seen.seenCount).toBe(reference.state!.seen.seenCount);
  });

  it('Worker 处理过程中执行占位补入与冲突段重排', async () => {
    const worker = spawnWorker();
    const sessionId = 'lifecycle-repair';
    start(worker, sessionId, 60_000, null);
    // 在处理进行中（首个进度点后）发送修复消息，避免与 done 释放竞态
    await nextMessage(
      worker,
      (message) =>
        message.type === 'progress' && message.sessionId === sessionId,
    );

    worker.postMessage({
      type: 'repair',
      sessionId,
      repair: { kind: 'placeholder', seq: 999_999 },
    });
    const placeholderAck = await nextMessage(
      worker,
      (message) =>
        message.type === 'repair' &&
        message.sessionId === sessionId &&
        message.record?.kind === 'placeholder',
    );
    expect(placeholderAck.record?.kind).toBe('placeholder');

    worker.postMessage({
      type: 'repair',
      sessionId,
      repair: { kind: 'reorder', startSeq: 10, orderedSeqs: [10, 11] },
    });
    const reorderAck = await nextMessage(
      worker,
      (message) =>
        message.type === 'repair' &&
        message.sessionId === sessionId &&
        message.record?.kind === 'reorder',
    );
    expect(reorderAck.record?.kind).toBe('reorder');
    worker.terminate();
  });

  it('连续两次 terminate 后仍可重新 spawn（资源可反复释放重建）', async () => {
    for (const round of [1, 2]) {
      const worker = spawnWorker();
      start(worker, `lifecycle-spawn-${round}`, 10_000, null);
      const result = await nextMessage(
        worker,
        (message) =>
          message.type === 'done' &&
          message.sessionId === `lifecycle-spawn-${round}`,
      );
      expect(result.state?.counts.total).toBe(10_000);
      worker.terminate();
    }
  });

  it('文件模式：Blob NDJSON 流式导入，正确检测异常与坏行', async () => {
    const lines: string[] = [];
    for (let seq = 1; seq <= 1_000; seq += 1) {
      lines.push(JSON.stringify({ seq, type: 'file-event' }));
    }
    lines.splice(500, 0, JSON.stringify({ seq: 600, type: 'jump' })); // gap
    lines.splice(800, 0, 'not-a-json-line'); // 坏行
    lines.splice(900, 0, JSON.stringify({ seq: 900, type: 'dup' })); // 重复
    const blob = new Blob([lines.join('\n') + '\n'], {
      type: 'application/x-ndjson',
    });

    const worker = spawnWorker();
    const sessionId = 'lifecycle-file';
    worker.postMessage({
      type: 'start',
      sessionId,
      source: { kind: 'file', name: 'sample.ndjson', size: blob.size },
      resumeFromLine: 0,
      resumeState: null,
      resumeBytes: 0,
      fileBlob: blob,
    });
    const result = await nextMessage(
      worker,
      (message) => message.type === 'done' && message.sessionId === sessionId,
    );
    worker.terminate();

    expect(result.state?.line).toBe(lines.length);
    expect(result.state?.counts.total).toBe(lines.length);
    expect(result.state?.counts.malformed).toBe(1);
    expect(result.state?.counts.gap).toBeGreaterThan(0);
    expect(result.state?.counts.duplicate).toBeGreaterThan(0);
  });
});
