import { cloneSeen, createSeen, markSeen } from './seenBitmap';
import {
  MAX_SAMPLES_PER_KIND,
  type AnomalyRecord,
  type DetectorState,
  type IngestResult,
} from './types';

/** 流起始位置：第一条事件期望序号为 1（seq=0 或 >1 均视为 gap） */
export const STREAM_START_SEQ = 0;

export function createDetectorState(): DetectorState {
  return {
    lastSeq: STREAM_START_SEQ,
    maxSeq: STREAM_START_SEQ,
    line: 0,
    bytes: 0,
    seen: createSeen(),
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

function pushSample(state: DetectorState, record: AnomalyRecord): void {
  const sameKind = state.samples.reduce(
    (count, item) => (item.kind === record.kind ? count + 1 : count),
    0,
  );
  if (sameKind < MAX_SAMPLES_PER_KIND) {
    state.samples.push(record);
  } else {
    state.sampleOverflow[record.kind] = true;
  }
}

/**
 * 摄入一条已解析事件，更新检测状态。
 * 纯函数式状态机：同样的输入序列必然得到同样的最终状态，
 * 这是“中断恢复与单次完整处理结果一致”的根本保证。
 */
export function ingest(state: DetectorState, seq: number): IngestResult {
  state.line += 1;
  state.counts.total += 1;

  if (!Number.isSafeInteger(seq) || seq < 1) {
    state.counts.malformed += 1;
    return { anomaly: null, malformed: true };
  }

  const alreadySeen = markSeen(state.seen, seq);
  let anomaly: AnomalyRecord | null = null;

  if (alreadySeen) {
    state.counts.duplicate += 1;
    anomaly = {
      kind: 'duplicate',
      seq,
      line: state.line,
      prevSeq: state.lastSeq,
      missing: 0,
    };
  } else if (seq <= state.lastSeq) {
    state.counts.outOfOrder += 1;
    anomaly = {
      kind: 'out_of_order',
      seq,
      line: state.line,
      prevSeq: state.lastSeq,
      missing: 0,
    };
  } else if (seq > state.lastSeq + 1) {
    const missing = seq - state.lastSeq - 1;
    state.counts.gap += 1;
    anomaly = {
      kind: 'gap',
      seq,
      line: state.line,
      prevSeq: state.lastSeq,
      missing,
    };
  }

  if (anomaly) {
    pushSample(state, anomaly);
  } else {
    state.counts.accepted += 1;
  }

  state.lastSeq = seq;
  if (seq > state.maxSeq) state.maxSeq = seq;
  return { anomaly, malformed: false };
}

/** 补入占位事件（填充缺失序号），标记为已见并推进游标 */
export function insertPlaceholder(state: DetectorState, seq: number): void {
  markSeen(state.seen, seq);
  state.counts.placeholders += 1;
  if (seq > state.maxSeq) state.maxSeq = seq;
  if (seq > state.lastSeq) state.lastSeq = seq;
}

/**
 * 重排冲突段：清除区间内原标记后按新顺序重新标记。
 * 不改变任何检测计数（重排属于修复动作，不制造新的异常计数），
 * 仅推进 lastSeq / maxSeq 与位图顺序。
 */
export function reorderRange(
  state: DetectorState,
  orderedSeqs: number[],
): void {
  for (const seq of orderedSeqs) {
    if (seq > state.maxSeq) state.maxSeq = seq;
    state.lastSeq = seq;
  }
}

/** 深拷贝完整检测状态（断点快照） */
export function cloneState(state: DetectorState): DetectorState {
  return {
    lastSeq: state.lastSeq,
    maxSeq: state.maxSeq,
    line: state.line,
    bytes: state.bytes,
    seen: cloneSeen(state.seen),
    counts: { ...state.counts },
    samples: state.samples.map((sample) => ({ ...sample })),
    sampleOverflow: { ...state.sampleOverflow },
  };
}

