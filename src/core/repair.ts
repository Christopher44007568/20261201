import { cloneState, insertPlaceholder } from './detector';
import { unmarkSeen } from './seenBitmap';
import type {
  Checkpoint,
  DetectorState,
  RepairRecord,
} from './types';

let recordSequence = 0;

export function makeRepairId(): string {
  recordSequence += 1;
  return `repair_${Date.now().toString(36)}_${recordSequence}`;
}

export function makeCheckpointId(): string {
  return `cp_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

/**
 * 在任意断点截取：深拷贝当前状态作为可回退快照。
 * 后续继续处理只在原状态上推进，回退时整体替换即可，无需重读数据。
 */
export function createCheckpoint(
  label: string,
  state: DetectorState,
  repairsApplied: number,
): Checkpoint {
  return {
    id: makeCheckpointId(),
    label,
    createdAt: Date.now(),
    line: state.line,
    bytes: state.bytes,
    state: cloneState(state),
    repairsApplied,
  };
}

/** 回退到断点：返回该断点的独立状态副本，调用方替换当前状态 */
export function restoreCheckpoint(checkpoint: Checkpoint): DetectorState {
  return cloneState(checkpoint.state);
}

/** 补入占位事件，填充缺失序号 */
export function applyPlaceholder(
  state: DetectorState,
  seq: number,
): RepairRecord {
  insertPlaceholder(state, seq);
  return {
    id: makeRepairId(),
    kind: 'placeholder',
    atLine: state.line,
    target: seq,
    note: `补入占位事件 seq=${seq}`,
    timestamp: Date.now(),
  };
}

/**
 * 重排冲突段：把区间内序号从位图清除，再按给定顺序重新登记。
 * 检测计数不变（修复不制造新异常），仅校正游标与位图。
 */
export function applyReorder(
  state: DetectorState,
  startSeq: number,
  orderedSeqs: number[],
): RepairRecord {
  for (const seq of orderedSeqs) {
    unmarkSeen(state.seen, seq);
  }
  for (const seq of orderedSeqs) {
    insertPlaceholder(state, seq);
    state.counts.placeholders -= 1; // 重排不计入占位计数
  }
  const endSeq = startSeq + orderedSeqs.length - 1;
  return {
    id: makeRepairId(),
    kind: 'reorder',
    atLine: state.line,
    target: startSeq,
    endSeq,
    note: `重排冲突段 seq=${startSeq}..${endSeq}（${orderedSeqs.length} 条）`,
    timestamp: Date.now(),
  };
}

/** 生成截取动作的修复日志（真正的状态替换由调用方通过 restoreCheckpoint 完成） */
export function recordTruncate(
  checkpoint: Checkpoint,
): RepairRecord {
  return {
    id: makeRepairId(),
    kind: 'truncate',
    atLine: checkpoint.line,
    target: checkpoint.line,
    note: `截取到行 ${checkpoint.line}，回退后从该断点继续`,
    timestamp: Date.now(),
  };
}
