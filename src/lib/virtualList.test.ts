import { describe, expect, it } from 'vitest';
import { buildMeasurements, findStartIndex, visibleRange } from './virtualList';

describe('虚拟列表测量', () => {
  it('累计偏移正确并可二分定位起始项', () => {
    const { items, totalHeight } = buildMeasurements(4, [10, 20, 30, 40]);
    expect(items.map((item) => item.offset)).toEqual([0, 10, 30, 60]);
    expect(totalHeight).toBe(100);
    expect(findStartIndex(items, 0)).toBe(0);
    expect(findStartIndex(items, 25)).toBe(1);
    expect(findStartIndex(items, 30)).toBe(2);
    expect(findStartIndex(items, 99)).toBe(3);
  });

  it('可视范围包含 overscan 余量', () => {
    const { items } = buildMeasurements(10, []);
    const range = visibleRange(items, 300, 200, 2);
    expect(range.start).toBeLessThanOrEqual(findStartIndex(items, 300));
    expect(range.end).toBeGreaterThan(range.start);
    expect(range.end).toBeLessThanOrEqual(10);
  });
});
