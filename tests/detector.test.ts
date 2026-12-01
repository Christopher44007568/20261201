import { describe, expect, it } from 'vitest';
import {
  createDetectorState,
  ingest,
  insertPlaceholder,
} from '../src/core/detector';
import { applyReorder } from '../src/core/repair';
import {
  createCheckpoint,
  restoreCheckpoint,
} from '../src/core/repair';
import { hasSeen } from '../src/core/seenBitmap';

describe('异常检测器', () => {
  it('识别正常递增流', () => {
    const state = createDetectorState();
    ingest(state, 1);
    ingest(state, 2);
    ingest(state, 3);
    expect(state.counts.accepted).toBe(3);
    expect(state.counts.gap).toBe(0);
    expect(state.counts.duplicate).toBe(0);
    expect(state.counts.outOfOrder).toBe(0);
  });

  it('检测序号跳跃并统计缺失数量', () => {
    const state = createDetectorState();
    ingest(state, 1);
    const result = ingest(state, 5);
    expect(result.anomaly?.kind).toBe('gap');
    expect(result.anomaly?.missing).toBe(3);
    expect(state.counts.gap).toBe(1);
  });

  it('检测重复事件', () => {
    const state = createDetectorState();
    ingest(state, 10);
    ingest(state, 11);
    const result = ingest(state, 10);
    expect(result.anomaly?.kind).toBe('duplicate');
    expect(state.counts.duplicate).toBe(1);
  });

  it('检测乱序到达（未出现过但小于当前游标）', () => {
    const state = createDetectorState();
    ingest(state, 1);
    ingest(state, 2);
    ingest(state, 4); // gap
    const result = ingest(state, 3);
    expect(result.anomaly?.kind).toBe('out_of_order');
    expect(state.counts.outOfOrder).toBe(1);
  });

  it('统计坏行（非法序号）', () => {
    const state = createDetectorState();
    ingest(state, 1);
    const result = ingest(state, -3);
    expect(result.malformed).toBe(true);
    expect(state.counts.malformed).toBe(1);
  });

  it('占位事件填充缺失序号并更新位图', () => {
    const state = createDetectorState();
    ingest(state, 1);
    ingest(state, 4);
    insertPlaceholder(state, 2);
    insertPlaceholder(state, 3);
    expect(state.counts.placeholders).toBe(2);
    expect(hasSeen(state.seen, 2)).toBe(true);
    expect(hasSeen(state.seen, 3)).toBe(true);
  });

  it('重排冲突段不改变检测计数', () => {
    const state = createDetectorState();
    for (const seq of [1, 2, 5, 3, 4]) ingest(state, seq);
    const before = { ...state.counts };
    applyReorder(state, 3, [3, 4, 5]);
    expect(state.counts).toEqual(before);
    expect(hasSeen(state.seen, 3)).toBe(true);
    expect(hasSeen(state.seen, 5)).toBe(true);
  });
});

describe('断点截取与恢复', () => {
  it('快照与当前状态互相独立，恢复后继续处理结果一致', () => {
    const first = createDetectorState();
    for (let seq = 1; seq <= 10; seq += 1) ingest(first, seq);
    const checkpoint = createCheckpoint('cp', first, 0);

    // 在原状态上制造“错误的后续处理”
    for (const seq of [99, 100, 101]) ingest(first, seq);
    expect(first.line).toBe(13);

    const restored = restoreCheckpoint(checkpoint);
    expect(restored.line).toBe(10);
    for (let seq = 11; seq <= 20; seq += 1) ingest(restored, seq);

    const uninterrupted = createDetectorState();
    for (let seq = 1; seq <= 20; seq += 1) ingest(uninterrupted, seq);
    expect(restored.counts).toEqual(uninterrupted.counts);
    expect(restored.lastSeq).toEqual(uninterrupted.lastSeq);
    expect(restored.seen.seenCount).toEqual(uninterrupted.seen.seenCount);
  });
});
