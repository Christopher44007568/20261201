import { createDetectorState, ingest } from '../core/detector';
import { expectedDefects, makeLine } from '../core/synthetic';
import type { DetectorState } from '../core/types';
import StreamWorker from '../worker/stream.worker.ts?worker';
import type { WorkerRequest, WorkerResponse } from '../worker/protocol';

const TOTAL_LINES = 5_000_000;
const SEED = 7;

const output = document.getElementById('accept-output');
const runButton = document.getElementById('accept-run') as HTMLButtonElement | null;
const cancelAtInput = document.getElementById(
  'accept-cancel-at',
) as HTMLInputElement | null;

function log(line: string): void {
  if (!output) return;
  output.textContent = `${output.textContent === '尚未运行' ? '' : output.textContent}${line}\n`;
  output.scrollTop = output.scrollHeight;
}

interface RunOutcome {
  state: DetectorState;
  workerTerminated: boolean;
  elapsedMs: number;
}

/** 启动一个 Worker 跑合成流，cancelAt 非空时到达该行数即终止 Worker */
function runWorker(cancelAt: number | null): Promise<RunOutcome> {
  return new Promise((resolve, reject) => {
    const worker = new StreamWorker();
    const sessionId = `accept_${Math.random().toString(36).slice(2)}`;
    const startedAt = performance.now();
    let terminated = false;
    let lastState: DetectorState | null = null;

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const message = event.data;
      if (message.sessionId !== sessionId) return;
      if (message.type === 'progress') {
        lastState = message.progress.state;
        if (cancelAt !== null && message.progress.state.line >= cancelAt && !terminated) {
          terminated = true;
          worker.terminate();
          resolve({
            state: lastState,
            workerTerminated: true,
            elapsedMs: performance.now() - startedAt,
          });
        }
      } else if (message.type === 'done') {
        resolve({
          state: message.state,
          workerTerminated: terminated,
          elapsedMs: performance.now() - startedAt,
        });
      } else if (message.type === 'error') {
        reject(new Error(message.message));
      }
    };
    worker.onerror = (event) => reject(new Error(event.message));

    const request: WorkerRequest = {
      type: 'start',
      sessionId,
      source: { kind: 'synthetic', totalLines: TOTAL_LINES, seed: SEED },
      resumeFromLine: 0,
      resumeState: null,
      resumeBytes: 0,
    };
    worker.postMessage(request);
  });
}

/** 用一个全新 Worker 从断点状态继续跑到结束 */
function resumeWorker(
  checkpointState: DetectorState,
  fromLine: number,
): Promise<RunOutcome> {
  return new Promise((resolve, reject) => {
    const worker = new StreamWorker();
    const sessionId = `accept_resume_${Math.random().toString(36).slice(2)}`;
    const startedAt = performance.now();

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const message = event.data;
      if (message.sessionId !== sessionId) return;
      if (message.type === 'done') {
        resolve({
          state: message.state,
          workerTerminated: false,
          elapsedMs: performance.now() - startedAt,
        });
      } else if (message.type === 'error') {
        reject(new Error(message.message));
      }
    };
    worker.onerror = (event) => reject(new Error(event.message));

    const request: WorkerRequest = {
      type: 'start',
      sessionId,
      source: { kind: 'synthetic', totalLines: TOTAL_LINES, seed: SEED },
      resumeFromLine: fromLine,
      resumeState: checkpointState,
      resumeBytes: 0,
    };
    worker.postMessage(request);
  });
}

/** Node 与浏览器共用的纯核心参考实现，校验 Worker 结果本身正确 */
function referenceRun(): DetectorState {
  const state = createDetectorState();
  for (let index = 0; index < TOTAL_LINES; index += 1) {
    ingest(state, makeLine(index, SEED).event.seq);
  }
  return state;
}

function countsEqual(a: DetectorState, b: DetectorState): boolean {
  return (Object.keys(a.counts) as (keyof DetectorState['counts'])[]).every(
    (key) => a.counts[key] === b.counts[key],
  );
}

async function runAcceptance(): Promise<void> {
  if (!runButton) return;
  runButton.disabled = true;
  const cancelAt = cancelAtInput ? Number(cancelAtInput.value) : TOTAL_LINES / 2;
  output!.textContent = '';
  try {
    log(`验收开始：${TOTAL_LINES.toLocaleString()} 行合成事件流`);

    log('① 参考实现（核心状态机，同线程）运行中…');
    const reference = referenceRun();
    log(`   计数 ${JSON.stringify(reference.counts)}`);

    log('② 单次完整 Worker 处理运行中…');
    const full = await runWorker(null);
    log(`   耗时 ${(full.elapsedMs / 1000).toFixed(1)}s，计数 ${JSON.stringify(full.state.counts)}`);

    log(`③ 第二次 Worker 在第 ${cancelAt.toLocaleString()} 行取消（terminate）…`);
    const interrupted = await runWorker(cancelAt);
    log(
      `   取消时已处理 ${interrupted.state.line.toLocaleString()} 行，` +
        `Worker 已终止=${interrupted.workerTerminated}`,
    );

    log('④ 新建 Worker，从断点状态恢复并继续处理（不重读已处理数据）…');
    const resumed = await resumeWorker(interrupted.state, interrupted.state.line);
    log(`   恢复段耗时 ${(resumed.elapsedMs / 1000).toFixed(1)}s`);

    const defects = expectedDefects(TOTAL_LINES, SEED);
    const checks: Array<{ name: string; pass: boolean; detail: string }> = [
      {
        name: '完整处理与参考实现计数一致',
        pass: countsEqual(full.state, reference),
        detail: JSON.stringify(full.state.counts),
      },
      {
        name: '恢复后最终计数与单次完整处理一致',
        pass: countsEqual(resumed.state, full.state),
        detail: `恢复=${JSON.stringify(resumed.state.counts)}`,
      },
      {
        name: '恢复后 lastSeq / 不同序号数一致',
        pass:
          resumed.state.lastSeq === full.state.lastSeq &&
          resumed.state.seen.seenCount === full.state.seen.seenCount,
        detail: `lastSeq ${resumed.state.lastSeq}=${full.state.lastSeq}，seen ${resumed.state.seen.seenCount}=${full.state.seen.seenCount}`,
      },
      {
        name: '注入缺陷计数符合预期',
        pass:
          full.state.counts.gap === defects.gap &&
          full.state.counts.duplicate === defects.duplicate &&
          full.state.counts.outOfOrder === defects.outOfOrder,
        detail: `gap=${defects.gap} duplicate=${defects.duplicate} outOfOrder=${defects.outOfOrder}`,
      },
      {
        name: '取消时 Worker 被释放（terminate 生效）',
        pass: interrupted.workerTerminated,
        detail: 'terminate() 已调用，线程句柄释放',
      },
      {
        name: '总行数正确',
        pass: resumed.state.counts.total === TOTAL_LINES,
        detail: `${resumed.state.counts.total} / ${TOTAL_LINES}`,
      },
    ];

    log('—— 验收结果 ——');
    let allPass = true;
    for (const check of checks) {
      allPass = allPass && check.pass;
      log(`${check.pass ? 'PASS' : 'FAIL'}  ${check.name}（${check.detail}）`);
    }
    log(allPass ? '✅ 全部验收项通过' : '❌ 存在失败项，请检查日志');
  } catch (error) {
    log(`验收异常：${error instanceof Error ? error.message : String(error)}`);
  } finally {
    runButton.disabled = false;
  }
}

runButton?.addEventListener('click', () => void runAcceptance());
