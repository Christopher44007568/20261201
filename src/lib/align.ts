import type { AlignRow, ChangeKind, Paragraph } from './types';
import { normalize, similarity } from './text';

export const MATCH_THRESHOLD = 0.5;

interface Pair {
  leftIndex: number;
  rightIndex: number;
  score: number;
}

/**
 * 贪心选取一对一最佳配对：每次取全局最高分且双方都未占用的候选。
 * 阈值以下不配对，保证改写段落仍能与原段落相认，而不是被当成新增/删除。
 */
function bestPairs(left: Paragraph[], right: Paragraph[]): Pair[] {
  const candidates: Pair[] = [];
  for (const l of left) {
    for (const r of right) {
      const score = similarity(l.text, r.text);
      if (score >= MATCH_THRESHOLD) {
        candidates.push({ leftIndex: l.index, rightIndex: r.index, score });
      }
    }
  }
  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.leftIndex !== b.leftIndex) return a.leftIndex - b.leftIndex;
    return a.rightIndex - b.rightIndex;
  });

  const usedLeft = new Set<number>();
  const usedRight = new Set<number>();
  const pairs: Pair[] = [];
  for (const candidate of candidates) {
    if (usedLeft.has(candidate.leftIndex) || usedRight.has(candidate.rightIndex)) {
      continue;
    }
    usedLeft.add(candidate.leftIndex);
    usedRight.add(candidate.rightIndex);
    pairs.push(candidate);
  }
  pairs.sort((a, b) => a.rightIndex - b.rightIndex);
  return pairs;
}

/**
 * 在“按右侧顺序排列”的配对序列上判断移动。
 * 先对左侧序号求最长不下降子序列（LIS）得到保持相对顺序的骨架，
 * 再把任何与骨架产生逆序交叉的配对一并标记为移动：
 * 相邻互换时两端都算移动，而不是只移动其中一端。
 */
function movedPairs(pairs: Pair[]): Set<Pair> {
  if (pairs.length === 0) return new Set();
  const tails: number[] = [];
  const prev: number[] = new Array(pairs.length).fill(-1);
  const tailIndex: number[] = [];

  for (let i = 0; i < pairs.length; i += 1) {
    const value = pairs[i].leftIndex;
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tails[mid] <= value) lo = mid + 1;
      else hi = mid;
    }
    tails[lo] = value;
    tailIndex[lo] = i;
    if (lo > 0) prev[i] = tailIndex[lo - 1];
  }

  const stationary = new Set<Pair>();
  let cursor = tailIndex[tails.length - 1];
  while (cursor !== -1) {
    stationary.add(pairs[cursor]);
    cursor = prev[cursor];
  }

  const moved = new Set<Pair>();
  pairs.forEach((pair, position) => {
    if (!stationary.has(pair)) {
      moved.add(pair);
      return;
    }
    const crosses = pairs.some((other, otherPosition) => {
      if (other === pair) return false;
      const orderFlipped =
        (position < otherPosition && pair.leftIndex > other.leftIndex) ||
        (position > otherPosition && pair.leftIndex < other.leftIndex);
      return orderFlipped;
    });
    if (crosses) moved.add(pair);
  });
  return moved;
}

function kindFor(moved: boolean, left: Paragraph, right: Paragraph): ChangeKind {
  const identical = normalize(left.text) === normalize(right.text);
  if (!moved) return identical ? 'same' : 'modified';
  return identical ? 'moved' : 'moved-modified';
}

let rowSequence = 0;

function nextRowId(): string {
  rowSequence += 1;
  return `row-${Date.now().toString(36)}-${rowSequence}`;
}

/**
 * 两版本段落对齐。
 * 输出按右侧版本的阅读顺序排列；左侧独有段落（删除）跟随其锚点插入，
 * 移动通过 LIS 判定，与文本修改相互独立。
 */
export function alignVersions(left: Paragraph[], right: Paragraph[]): AlignRow[] {
  const pairs = bestPairs(left, right);
  const moved = movedPairs(pairs);
  const pairByRight = new Map<number, Pair>();
  const pairByLeft = new Map<number, Pair>();
  for (const pair of pairs) {
    pairByRight.set(pair.rightIndex, pair);
    pairByLeft.set(pair.leftIndex, pair);
  }

  const rows: AlignRow[] = [];
  const emittedLeft = new Set<number>();

  const flushDeletedBefore = (anchorLeft: number | null) => {
    for (const paragraph of left) {
      if (emittedLeft.has(paragraph.index)) continue;
      if (pairByLeft.has(paragraph.index)) continue;
      if (anchorLeft !== null && paragraph.index >= anchorLeft) continue;
      emittedLeft.add(paragraph.index);
      rows.push({
        id: nextRowId(),
        left: paragraph,
        right: null,
        similarity: 0,
        kind: 'deleted',
        matched: false
      });
    }
  };

  for (const paragraph of right) {
    const pair = pairByRight.get(paragraph.index);
    if (!pair) {
      rows.push({
        id: nextRowId(),
        left: null,
        right: paragraph,
        similarity: 0,
        kind: 'added',
        matched: false
      });
      continue;
    }

    flushDeletedBefore(pair.leftIndex);
    const leftParagraph = left[pair.leftIndex];
    const isMoved = moved.has(pair);
    emittedLeft.add(pair.leftIndex);
    rows.push({
      id: nextRowId(),
      left: leftParagraph,
      right: paragraph,
      similarity: pair.score,
      kind: kindFor(isMoved, leftParagraph, paragraph),
      matched: true
    });
  }
  flushDeletedBefore(null);

  return rows;
}
