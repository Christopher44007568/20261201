import { describe, expect, it } from 'vitest';
import {
  createDetectorState,
  ingest,
  insertPlaceholder,
} from '../src/core/detector';
import {
  applyPlaceholder,
  applyReorder,
  createCheckpoint,
  restoreCheckpoint,
} from '../src/core/repair';
import { expectedDefects, makeLine } from '../src/core/synthetic';
import type { DetectorState } from '../src/core/types';

/**
 * 验收：500 万行事件流。
 * Node 环境复用浏览器 Worker 内的同一套核心状态机，
 * 并模拟“中途取消（释放运行上下文）→ 从断点状态恢复 → 继续处理”。
 * 浏览器内的等价 Worker 级验收由 src/ui/acceptance.ts 提供。
 */
const TOTAL = 5_000_000;
const SEED = 7;
const CANCEL_AT = 2_500_000;

function runFull(): DetectorState {
  const state = createDetectorState();
  for (let index = 0; index < TOTAL; index += 1) {
    ingest(state, makeLine(index, SEED).event.seq);
  }
  return state;
}

/** 模拟取消：跑到 CANCEL_AT 后整体快照状态，丢弃运行时上下文 */
function runUntilCancel(): DetectorState {
  const state = createDetectorState();
  for (let index = 0; index < CANCEL_AT; index += 1) {
    ingest(state, makeLine(index, SEED).event.seq);
  }
  return structuredClone(state);
}

/** 模拟恢复：从断点状态继续，不重读前 CANCEL_AT 行 */
function resumeFrom(checkpoint: DetectorState): DetectorState {
  const state = structuredClone(checkpoint);
  for (let index = state.line; index < TOTAL; index += 1) {
    ingest(state, makeLine(index, SEED).event.seq);
  }
  return state;
}

describe('500 万行验收', () => {
  it('取消后恢复的断点、计数与单次完整处理一致', () => {
    const full = runFull();
    const interrupted = runUntilCancel();

    expect(interrupted.line).toBe(CANCEL_AT);

    const resumed = resumeFrom(interrupted);

    expect(resumed.line).toBe(TOTAL);
    expect(resumed.counts).toEqual(full.counts);
    expect(resumed.lastSeq).toBe(full.lastSeq);
    expect(resumed.maxSeq).toBe(full.maxSeq);
    expect(resumed.seen.seenCount).toBe(full.seen.seenCount);

    const expected = expectedDefects(TOTAL, SEED);
    expect(full.counts.gap).toBe(expected.gap);
    expect(full.counts.duplicate).toBe(expected.duplicate);
    expect(full.counts.outOfOrder).toBe(expected.outOfOrder);
    expect(full.counts.total).toBe(TOTAL);
  });

  it('断点截取 + 占位补入 + 重放修复在恢复后仍与连续处理一致', () => {
    // 连续处理（含修复）的参考路径
    const reference = createDetectorState();
    for (let index = 0; index < TOTAL; index += 1) {
      ingest(reference, makeLine(index, SEED).event.seq);
    }
    // 第一个 gap 缺失的序号，补一个占位
    const firstGap = reference.samples.find((sample) => sample.kind === 'gap');
    expect(firstGap).toBeDefined();
    const missingSeq = firstGap!.prevSeq + 1;
    applyPlaceholder(reference, missingSeq);

    // 中断路径：先跑到一半，建断点快照（模拟 Worker 被 terminate）
    const before = runUntilCancel();
    const checkpoint = createCheckpoint('half', before, 0);
    const restored = restoreCheckpoint(checkpoint);
    for (let index = restored.line; index < TOTAL; index += 1) {
      ingest(restored, makeLine(index, SEED).event.seq);
    }
    applyPlaceholder(restored, missingSeq);

    expect(restored.counts).toEqual(reference.counts);
    expect(restored.seen.seenCount).toBe(reference.seen.seenCount);
  });

  it('冲突段重放：中断前后执行同一重排，结果一致', () => {
    const build = (): DetectorState => {
      const state = createDetectorState();
      for (let index = 0; index < 10_000; index += 1) {
        ingest(state, makeLine(index, SEED).event.seq);
      }
      return state;
    };

    const continuous = build();
    applyReorder(continuous, 101, [101, 102]);

    const interrupted = build();
    const checkpoint = createCheckpoint('cp', interrupted, 0);
    const restored = restoreCheckpoint(checkpoint);
    applyReorder(restored, 101, [101, 102]);

    expect(restored.counts).toEqual(continuous.counts);
    expect(restored.seen.seenCount).toBe(continuous.seen.seenCount);
  });

  it('位图内存受控：500 万序号的分页位图远小于全量 Set', () => {
    const state = runFull();
    const pageCount = Object.keys(state.seen.pages).length;
    // 每页 4096 个序号，500 万序号页数约 1221 页
    expect(pageCount).toBeLessThan(1500);
    const uint32Words = pageCount * 128;
    const bitmapBytes = uint32Words * 4;
    // 约 625 KB 量级，显著小于 Set<number> 的数十 MB
    expect(bitmapBytes).toBeLessThan(2 * 1024 * 1024);
  });

  it('占位 API 直接可用（核心模块冒烟）', () => {
    const state = createDetectorState();
    ingest(state, 1);
    ingest(state, 3);
    insertPlaceholder(state, 2);
    expect(state.counts.placeholders).toBe(1);
  });
});
