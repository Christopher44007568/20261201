import { describe, expect, it } from 'vitest';
import { buildBlocks } from './blocks';
import type { RowData } from '../types';

function rows(groups: string[]): RowData[] {
  return groups.map((groupKey, index) => ({
    id: `r${index}`,
    groupKey,
    cells: {},
  }));
}

function heights(ids: string[], value: number): Map<string, number> {
  return new Map(ids.map((id) => [id, value]));
}

describe('buildBlocks', () => {
  it('按相邻同组行生成原子块，组边界不合并', () => {
    const data = rows(['A', 'A', 'B', 'B', 'B', 'A']);
    const blocks = buildBlocks(
      { rows: data, rowHeights: heights(data.map((row) => row.id), 10), pinnedRowIds: new Set() },
      100,
    );
    expect(blocks.map((block) => block.groupKey)).toEqual(['A', 'B', 'A']);
    expect(blocks.map((block) => block.rowIds.length)).toEqual([2, 3, 1]);
    expect(blocks.every((block) => !block.pinned && !block.overflow)).toBe(true);
  });

  it('完全固定的相邻块合并为 pinned 块；组内仅部分固定时不拆组，按未固定块处理', () => {
    const data = rows(['A', 'A', 'B', 'B']);
    const pinned = new Set(['r1', 'r2', 'r3']);
    const blocks = buildBlocks(
      { rows: data, rowHeights: heights(data.map((row) => row.id), 10), pinnedRowIds: pinned },
      100,
    );
    expect(blocks).toHaveLength(2);
    expect(blocks[0].rowIds).toEqual(['r0', 'r1']);
    expect(blocks[0].pinned).toBe(false);
    expect(blocks[1].rowIds).toEqual(['r2', 'r3']);
    expect(blocks[1].pinned).toBe(true);
  });

  it('块高于可用高度时标记 overflow', () => {
    const data = rows(['A', 'A']);
    const blocks = buildBlocks(
      { rows: data, rowHeights: heights(data.map((row) => row.id), 60), pinnedRowIds: new Set() },
      100,
    );
    expect(blocks[0].heightPx).toBe(120);
    expect(blocks[0].overflow).toBe(true);
  });

  it('空数据返回空数组', () => {
    expect(buildBlocks({ rows: [], rowHeights: new Map(), pinnedRowIds: new Set() }, 100)).toEqual([]);
  });
});
