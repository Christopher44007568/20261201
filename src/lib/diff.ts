import type { ParagraphPair } from "./types";

export const PAIR_ROW_HEIGHT = 140;
export const FOLD_ROW_HEIGHT = 48;

export type DiffStatus = "same" | "changed";

export interface PairDisplayRow {
  kind: "pair";
  key: string;
  top: number;
  height: number;
  pairIndex: number;
  pair: ParagraphPair;
  status: DiffStatus;
}

export interface FoldDisplayRow {
  kind: "fold";
  key: string;
  top: number;
  height: number;
  pairStart: number;
  pairEnd: number;
  count: number;
  sectionTitle: string;
}

export type DisplayRow = PairDisplayRow | FoldDisplayRow;

export interface FoldGroup {
  id: string;
  start: number;
  end: number;
  sectionId: string;
  sectionTitle: string;
}

export interface DisplayModel {
  rows: DisplayRow[];
  totalHeight: number;
  foldGroups: FoldGroup[];
}

export interface BuildRowsOptions {
  foldSame: boolean;
  diffOnly: boolean;
  revealedFolds: ReadonlySet<string>;
}

export interface DiffPart {
  text: string;
  changed: boolean;
}

export function splitInlineDiff(left: string, right: string) {
  const a = Array.from(left);
  const b = Array.from(right);
  let prefix = 0;
  let suffix = 0;

  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) {
    prefix += 1;
  }
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const leftParts: DiffPart[] = [];
  const rightParts: DiffPart[] = [];

  if (prefix > 0) {
    const text = a.slice(0, prefix).join("");
    leftParts.push({ text, changed: false });
    rightParts.push({ text, changed: false });
  }

  const leftChanged = a.slice(prefix, a.length - suffix).join("");
  const rightChanged = b.slice(prefix, b.length - suffix).join("");
  if (leftChanged) leftParts.push({ text: leftChanged, changed: true });
  if (rightChanged) rightParts.push({ text: rightChanged, changed: true });

  if (suffix > 0) {
    const text = a.slice(a.length - suffix).join("");
    leftParts.push({ text, changed: false });
    rightParts.push({ text, changed: false });
  }

  return { leftParts, rightParts };
}

export function buildDisplayModel(
  paragraphs: ParagraphPair[],
  options: BuildRowsOptions,
): DisplayModel {
  const rows: DisplayRow[] = [];
  const foldGroups: FoldGroup[] = [];
  let top = 0;
  let cursor = 0;

  const pushPair = (index: number) => {
    const pair = paragraphs[index];
    rows.push({
      kind: "pair",
      key: `pair-${pair.id}`,
      top,
      height: PAIR_ROW_HEIGHT,
      pairIndex: index,
      pair,
      status: pair.left === pair.right ? "same" : "changed",
    });
    top += PAIR_ROW_HEIGHT;
  };

  while (cursor < paragraphs.length) {
    const first = paragraphs[cursor];
    const isSame = first.left === first.right;
    let end = cursor + 1;
    while (
      end < paragraphs.length &&
      paragraphs[end].sectionId === first.sectionId &&
      (paragraphs[end].left === paragraphs[end].right) === isSame
    ) {
      end += 1;
    }

    const runLength = end - cursor;
    const foldEligible =
      isSame && (options.diffOnly || (options.foldSame && runLength >= 3));
    const foldId = `fold-${first.sectionId}-${cursor}`;

    if (foldEligible) {
      foldGroups.push({
        id: foldId,
        start: cursor,
        end: end - 1,
        sectionId: first.sectionId,
        sectionTitle: first.article,
      });
    }

    if (foldEligible && !options.revealedFolds.has(foldId)) {
      rows.push({
        kind: "fold",
        key: foldId,
        top,
        height: FOLD_ROW_HEIGHT,
        pairStart: cursor,
        pairEnd: end - 1,
        count: runLength,
        sectionTitle: first.article,
      });
      top += FOLD_ROW_HEIGHT;
    } else {
      for (let index = cursor; index < end; index += 1) {
        pushPair(index);
      }
    }

    cursor = end;
  }

  return { rows, totalHeight: top, foldGroups };
}

export function getVisibleRowRange(
  rows: DisplayRow[],
  scrollTop: number,
  viewportHeight: number,
  overscan = 4,
) {
  if (rows.length === 0) return { start: 0, end: 0 };

  let low = 0;
  let high = rows.length - 1;
  let firstVisible = rows.length - 1;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const row = rows[middle];
    if (row.top + row.height >= scrollTop) {
      firstVisible = middle;
      high = middle - 1;
    } else {
      low = middle + 1;
    }
  }

  let lastVisible = firstVisible;
  const bottom = scrollTop + viewportHeight;
  while (lastVisible < rows.length && rows[lastVisible].top < bottom) {
    lastVisible += 1;
  }

  return {
    start: Math.max(0, firstVisible - overscan),
    end: Math.min(rows.length, lastVisible + overscan),
  };
}
