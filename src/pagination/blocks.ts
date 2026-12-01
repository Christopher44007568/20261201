import type { Block, RowData } from '../types';

export interface BlockBuildInput {
  rows: RowData[];
  rowHeights: Map<string, number>;
  pinnedRowIds: ReadonlySet<string>;
}

function sumRowHeights(rowIds: string[], rowHeights: Map<string, number>): number {
  let total = 0;
  for (const rowId of rowIds) {
    total += rowHeights.get(rowId) ?? 0;
  }
  return total;
}

function makeBlock(
  id: string,
  rowIds: string[],
  groupKey: string | null,
  pinned: boolean,
  rowHeights: Map<string, number>,
  usableHeightPx: number,
): Block {
  const heightPx = sumRowHeights(rowIds, rowHeights);
  return {
    id,
    kind: pinned ? 'pinned' : groupKey === null ? 'solo' : 'group',
    groupKey,
    rowIds,
    heightPx,
    pinned,
    overflow: heightPx > usableHeightPx,
  };
}

function allPinned(rowIds: string[], pinnedRowIds: ReadonlySet<string>): boolean {
  return rowIds.every((rowId) => pinnedRowIds.has(rowId));
}

/**
 * 先按相邻同组行生成原子块，再把完全落在“固定同页”集合内的相邻块合并，
 * 保证组边界与固定集合都不会被分页拆开（除非块本身超出整页可用高度）。
 */
export function buildBlocks(input: BlockBuildInput, usableHeightPx: number): Block[] {
  const { rows, rowHeights, pinnedRowIds } = input;
  if (rows.length === 0) {
    return [];
  }

  const atomic: { rowIds: string[]; groupKey: string | null }[] = [];
  let currentIds: string[] = [];
  let currentGroup: string | null = rows[0].groupKey;

  const flush = () => {
    if (currentIds.length > 0) {
      atomic.push({ rowIds: currentIds, groupKey: currentGroup });
      currentIds = [];
    }
  };

  for (const row of rows) {
    if (currentIds.length > 0 && row.groupKey !== currentGroup) {
      flush();
      currentGroup = row.groupKey;
    }
    currentIds.push(row.id);
  }
  flush();

  const blocks: Block[] = [];
  let bufferIds: string[] = [];
  let bufferGroup: string | null = atomic[0].groupKey;
  let bufferPinned = false;
  let sequence = 0;

  const emit = () => {
    if (bufferIds.length > 0) {
      sequence += 1;
      blocks.push(
        makeBlock(
          `B${String(sequence).padStart(3, '0')}`,
          bufferIds,
          bufferGroup,
          bufferPinned,
          rowHeights,
          usableHeightPx,
        ),
      );
      bufferIds = [];
    }
  };

  for (const chunk of atomic) {
    const chunkPinned = allPinned(chunk.rowIds, pinnedRowIds);
    if (bufferIds.length === 0) {
      bufferIds = [...chunk.rowIds];
      bufferGroup = chunk.groupKey;
      bufferPinned = chunkPinned;
    } else if (bufferPinned && chunkPinned) {
      bufferIds.push(...chunk.rowIds);
    } else {
      emit();
      bufferIds = [...chunk.rowIds];
      bufferGroup = chunk.groupKey;
      bufferPinned = chunkPinned;
    }
  }
  emit();

  return blocks;
}
