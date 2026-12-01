import { describe, expect, it } from 'vitest';
import {
  expectedDefects,
  makeLine,
  seqAt,
} from '../src/core/synthetic';
import { createDetectorState, ingest } from '../src/core/detector';

describe('确定性合成事件流', () => {
  it('同一行号始终生成相同内容', () => {
    expect(makeLine(42, 7).text).toBe(makeLine(42, 7).text);
    expect(makeLine(42, 7).event.seq).toBe(seqAt(42, 7));
  });

  it('注入三类缺陷且计数符合期望', () => {
    const total = 100_000;
    const seed = 3;
    const state = createDetectorState();
    for (let index = 0; index < total; index += 1) {
      ingest(state, makeLine(index, seed).event.seq);
    }
    const expected = expectedDefects(total, seed);
    expect(state.counts.gap).toBe(expected.gap);
    expect(state.counts.duplicate).toBe(expected.duplicate);
    expect(state.counts.outOfOrder).toBe(expected.outOfOrder);
    expect(state.seen.seenCount).toBe(expected.distinctSeqs);
    expect(state.counts.total).toBe(total);
  });

  it('缺陷区域判定：乱序、重复、跳号', () => {
    const seed = 0;
    expect(seqAt(100, seed)).toBe(100); // 与 99 行的 100 重复
    expect(seqAt(300, seed)).toBe(302); // 跳过 301
    expect(seqAt(500, seed)).toBe(502); // 500 行先出现 502
    expect(seqAt(501, seed)).toBe(501); // 501 行出现 501（未出现过的乱序）
  });
});
