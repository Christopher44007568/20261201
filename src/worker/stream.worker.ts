import {
  createDetectorState,
  ingest,
  reorderRange,
} from '../core/detector';
import { NdjsonParser, type ParsedLine } from '../core/ndjson';
import {
  applyPlaceholder,
  applyReorder,
  createCheckpoint,
} from '../core/repair';
import { makeLine } from '../core/synthetic';
import type { DetectorState } from '../core/types';
import type { WorkerRequest, WorkerResponse } from './protocol';

/** 每处理多少行让出一次事件循环，保证 cancel 消息可及时插队 */
const YIELD_EVERY_LINES = 2_000;
/** 每多少行上报一次进度（进度携带完整状态，可直接用于恢复） */
const PROGRESS_EVERY_LINES = 25_000;
/** 合成模式每批生成的行数，平衡消息频率与调度开销 */
const SYNTHETIC_BATCH = 1_000;

interface ActiveRun {
  sessionId: string;
  state: DetectorState;
  canceled: boolean;
  parser: NdjsonParser;
  /** synthetic 模式下的下一个待生成行号 */
  nextLine: number;
  totalLines: number;
  seed: number;
  mode: 'synthetic' | 'file';
  /** 自上次让出事件循环后处理的行数 */
  linesSinceYield: number;
}

let active: ActiveRun | null = null;

function post(message: WorkerResponse): void {
  (self as unknown as Worker).postMessage(message);
}

function yieldToLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  try {
    switch (request.type) {
      case 'start':
        await handleStart(request);
        break;
      case 'fileChunk':
        handleFileChunk(request.sessionId, request.text);
        break;
      case 'fileEnd':
        await handleFileEnd(request.sessionId);
        break;
      case 'cancel':
        handleCancel(request.sessionId);
        break;
      case 'checkpoint':
        handleCheckpoint(request.sessionId, request.label, request.repairsApplied);
        break;
      case 'repair':
        handleRepair(request);
        break;
    }
  } catch (error) {
    post({
      type: 'error',
      sessionId: request.sessionId,
      message: error instanceof Error ? error.message : String(error),
    });
  }
};

async function handleStart(
  request: Extract<WorkerRequest, { type: 'start' }>,
): Promise<void> {
  if (active) {
    throw new Error('已有正在运行的处理任务，请先取消或等待完成');
  }
  const state = request.resumeState
    ? structuredClone(request.resumeState)
    : createDetectorState();

  active = {
    sessionId: request.sessionId,
    state,
    canceled: false,
    parser: new NdjsonParser(),
    nextLine: request.resumeFromLine,
    totalLines:
      request.source.kind === 'synthetic' ? request.source.totalLines : 0,
    seed: request.source.kind === 'synthetic' ? request.source.seed : 0,
    mode: request.source.kind,
    linesSinceYield: 0,
  };

  if (active.mode === 'synthetic') {
    await runSynthetic(active);
  } else if (request.fileBlob) {
    await consumeFileBlob(active, request.fileBlob);
  }
  // 无 Blob 时等待主线程通过 fileChunk 喂入（分块传输模式）
}

async function runSynthetic(run: ActiveRun): Promise<void> {
  while (run.nextLine < run.totalLines) {
    if (run.canceled) {
      emitCanceled(run);
      return;
    }
    const batchEnd = Math.min(run.nextLine + SYNTHETIC_BATCH, run.totalLines);
    for (; run.nextLine < batchEnd; run.nextLine += 1) {
      const line = makeLine(run.nextLine, run.seed);
      consumeParsed(run, run.parser.push(line.text).events);
      await maybeYield(run);
      if (run.canceled) {
        emitCanceled(run);
        return;
      }
    }
  }
  emitDone(run);
}

async function consumeFileBlob(run: ActiveRun, blob: Blob): Promise<void> {
  const stream = blob.stream() as unknown as ReadableStream<Uint8Array>;
  const reader = stream.getReader();
  const decoder = new TextDecoder();

  while (true) {
    if (run.canceled) {
      reader.releaseLock();
      emitCanceled(run);
      return;
    }
    const { value, done } = await reader.read();
    if (done) break;
    const text = decoder.decode(value, { stream: true });
    consumeParsed(run, run.parser.push(text).events);
    await maybeYield(run);
  }
  consumeParsed(run, run.parser.flush());
  if (run.canceled) {
    emitCanceled(run);
    return;
  }
  emitDone(run);
}

function handleFileChunk(sessionId: string, text: string): void {
  const run = requireRun(sessionId);
  consumeParsed(run, run.parser.push(text).events);
  void maybeYield(run);
}

async function handleFileEnd(sessionId: string): Promise<void> {
  const run = requireRun(sessionId);
  consumeParsed(run, run.parser.flush());
  if (run.canceled) {
    emitCanceled(run);
    return;
  }
  emitDone(run);
}

/** 统一的行摄入入口：坏行计入 malformed，合法事件进入检测状态机 */
function consumeParsed(run: ActiveRun, lines: ParsedLine[]): void {
  for (const parsed of lines) {
    run.state.bytes += parsed.byteSize;
    if (parsed.malformed || !parsed.event) {
      run.state.line += 1;
      run.state.counts.total += 1;
      run.state.counts.malformed += 1;
    } else {
      ingest(run.state, parsed.event.seq);
    }
    run.linesSinceYield += 1;
    if (run.state.line % PROGRESS_EVERY_LINES === 0) {
      emitProgress(run);
    }
  }
}

/** 周期性让出事件循环，使 cancel / repair / checkpoint 消息能够被调度 */
async function maybeYield(run: ActiveRun): Promise<void> {
  if (run.linesSinceYield >= YIELD_EVERY_LINES) {
    run.linesSinceYield = 0;
    await yieldToLoop();
  }
}

function handleCancel(sessionId: string): void {
  const run = requireRun(sessionId);
  run.canceled = true;
}

function handleCheckpoint(
  sessionId: string,
  label: string,
  repairsApplied: number,
): void {
  const run = requireRun(sessionId);
  const checkpoint = createCheckpoint(label, run.state, repairsApplied);
  post({ type: 'checkpoint', sessionId, checkpoint });
}

function handleRepair(request: Extract<WorkerRequest, { type: 'repair' }>): void {
  const run = requireRun(request.sessionId);
  if (request.repair.kind === 'placeholder') {
    const record = applyPlaceholder(run.state, request.repair.seq);
    post({ type: 'repair', sessionId: request.sessionId, record });
  } else {
    const record = applyReorder(
      run.state,
      request.repair.startSeq,
      request.repair.orderedSeqs,
    );
    reorderRange(run.state, request.repair.orderedSeqs);
    post({ type: 'repair', sessionId: request.sessionId, record });
  }
}

function emitProgress(run: ActiveRun): void {
  post({
    type: 'progress',
    sessionId: run.sessionId,
    progress: {
      state: structuredClone(run.state),
      totalLines: run.mode === 'synthetic' ? run.totalLines : undefined,
    },
  });
}

function emitDone(run: ActiveRun): void {
  post({
    type: 'done',
    sessionId: run.sessionId,
    state: structuredClone(run.state),
    samples: structuredClone(run.state.samples),
    overflow: { ...run.state.sampleOverflow },
  });
  active = null;
}

function emitCanceled(run: ActiveRun): void {
  post({
    type: 'canceled',
    sessionId: run.sessionId,
    state: structuredClone(run.state),
  });
  active = null;
}

function requireRun(sessionId: string): ActiveRun {
  if (!active || active.sessionId !== sessionId) {
    throw new Error('未找到匹配的处理会话');
  }
  return active;
}
