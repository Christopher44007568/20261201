import type { AlignRow, ChangeKind, Paragraph, ThreeWayRow, VersionId } from './types';
import { alignVersions } from './align';

export interface ThreeWayResult {
  rows: ThreeWayRow[];
  align12: AlignRow[];
  align23: AlignRow[];
}

function indexOrNull(paragraph: Paragraph | null): number | null {
  return paragraph ? paragraph.index : null;
}

/**
 * 将 v1→v2 与 v2→v3 两次对齐链接为三版本行。
 * 以 v2 为主干：每个 v2 段落恰好出现一次；v1 独有与 v3 独有段落
 * 按相邻锚点插入，保证逐段对应、不丢失、不重复。
 */
export function alignThreeWays(
  v1: Paragraph[],
  v2: Paragraph[],
  v3: Paragraph[]
): ThreeWayResult {
  const align12 = alignVersions(v1, v2);
  const align23 = alignVersions(v2, v3);

  const row23ByV2 = new Map<number, AlignRow>();
  const v3OnlyByAnchor = new Map<number | null, AlignRow[]>();
  let lastV2Anchor: number | null = null;
  for (const row of align23) {
    if (row.left) {
      row23ByV2.set(row.left.index, row);
      lastV2Anchor = row.left.index;
    } else {
      const bucket = v3OnlyByAnchor.get(lastV2Anchor) ?? [];
      bucket.push(row);
      v3OnlyByAnchor.set(lastV2Anchor, bucket);
    }
  }

  const rows12ByV2 = new Map<number, AlignRow>();
  for (const row of align12) {
    if (row.right) rows12ByV2.set(row.right.index, row);
  }

  const rows: ThreeWayRow[] = [];
  const flushedAnchors = new Set<number | null>();

  const pushV3OnlyAfter = (anchorV2Index: number | null) => {
    if (flushedAnchors.has(anchorV2Index)) return;
    flushedAnchors.add(anchorV2Index);
    const bucket = v3OnlyByAnchor.get(anchorV2Index);
    if (!bucket) return;
    for (const row of bucket) {
      rows.push({
        id: row.id,
        v1: null,
        v2: null,
        v3: row.right,
        change12: 'added',
        change23: row.kind
      });
    }
  };

  for (const row12 of align12) {
    const v2Index = indexOrNull(row12.right);

    if (v2Index === null) {
      rows.push({
        id: row12.id,
        v1: row12.left,
        v2: null,
        v3: null,
        change12: row12.kind,
        change23: 'deleted'
      });
      continue;
    }

    pushV3OnlyAfter(v2Index);
    const row23 = row23ByV2.get(v2Index);
    rows.push({
      id: row12.id,
      v1: row12.left,
      v2: row12.right,
      v3: row23?.right ?? null,
      change12: row12.kind,
      change23: row23 ? row23.kind : 'deleted'
    });
  }
  pushV3OnlyAfter(null);

  return { rows, align12, align23 };
}

export function cellOf(row: ThreeWayRow, version: VersionId): Paragraph | null {
  return row[version];
}

export function rowHasKind(row: ThreeWayRow, kind: ChangeKind): boolean {
  return row.change12 === kind || row.change23 === kind;
}
