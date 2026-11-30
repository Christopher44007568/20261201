import type { CharDiffSegment, Paragraph } from './types';

/**
 * 按空行或单换行切分段落，折叠每行首尾空白与连续空行。
 * 保留段落内部的标点与文字，不做任何语义改写。
 */
export function splitParagraphs(raw: string): Paragraph[] {
  return raw
    .replace(/\r\n?/g, '\n')
    .split(/\n{1,}/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((text, index) => ({ index, text }));
}

/** 比较前的轻量归一化：仅折叠空白，不改动字符内容。 */
export function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function bigrams(text: string): Map<string, number> {
  const normalized = normalize(text);
  const map = new Map<string, number>();
  if (normalized.length === 0) return map;
  if (normalized.length === 1) {
    map.set(normalized, 1);
    return map;
  }
  for (let i = 0; i < normalized.length - 1; i += 1) {
    const gram = normalized.slice(i, i + 2);
    map.set(gram, (map.get(gram) ?? 0) + 1);
  }
  return map;
}

/**
 * 字符二元组 Sørensen–Dice 系数，适合中文等无空格文本。
 * 返回 0..1，完全相同（含归一化后相同）为 1。
 */
export function similarity(a: string, b: string): number {
  const left = normalize(a);
  const right = normalize(b);
  if (left.length === 0 && right.length === 0) return 1;
  if (left.length === 0 || right.length === 0) return 0;
  if (left === right) return 1;

  const leftGrams = bigrams(left);
  const rightGrams = bigrams(right);
  let overlap = 0;
  for (const [gram, count] of leftGrams) {
    const other = rightGrams.get(gram);
    if (other !== undefined) overlap += Math.min(count, other);
  }
  const total = left.length - 1 + (right.length - 1);
  return total === 0 ? 0 : (2 * overlap) / total;
}

/**
 * 基于 LCS 的字符级差异，返回可直接渲染的分段。
 * 时间复杂度 O(n*m)，段落长度通常可控。
 */
export function charDiff(oldText: string, newText: string): CharDiffSegment[] {
  const a = Array.from(oldText);
  const b = Array.from(newText);
  const rows = a.length;
  const cols = b.length;
  const lcs: number[][] = Array.from({ length: rows + 1 }, () =>
    new Array<number>(cols + 1).fill(0)
  );

  for (let i = rows - 1; i >= 0; i -= 1) {
    for (let j = cols - 1; j >= 0; j -= 1) {
      lcs[i][j] =
        a[i] === b[j]
          ? lcs[i + 1][j + 1] + 1
          : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }

  const segments: CharDiffSegment[] = [];
  let i = 0;
  let j = 0;
  const push = (type: CharDiffSegment['type'], text: string) => {
    if (text.length === 0) return;
    const last = segments[segments.length - 1];
    if (last && last.type === type) last.text += text;
    else segments.push({ type, text });
  };

  while (i < rows && j < cols) {
    if (a[i] === b[j]) {
      push('equal', a[i]);
      i += 1;
      j += 1;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      push('delete', a[i]);
      i += 1;
    } else {
      push('insert', b[j]);
      j += 1;
    }
  }
  while (i < rows) {
    push('delete', a[i]);
    i += 1;
  }
  while (j < cols) {
    push('insert', b[j]);
    j += 1;
  }
  return segments;
}
