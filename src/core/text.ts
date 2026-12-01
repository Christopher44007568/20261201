import { fnv1a } from './hash';
import type { Paragraph, ParsedDoc, TextRange } from './types';

export const CONTEXT_RADIUS = 32;

/**
 * 以换行切分段落，保留每段在全文中的绝对偏移。
 * 换行符本身不属于任何段落内容。
 */
export function parseDocument(text: string): ParsedDoc {
  const paragraphs: Paragraph[] = [];
  let cursor = 0;
  let index = 0;
  while (cursor <= text.length) {
    const newline = text.indexOf('\n', cursor);
    const end = newline === -1 ? text.length : newline;
    const segment = text.slice(cursor, end);
    paragraphs.push({
      index,
      start: cursor,
      end,
      text: segment,
      hash: fnv1a(segment),
    });
    index += 1;
    if (newline === -1) break;
    cursor = newline + 1;
  }
  return { text, paragraphs };
}

export function findAll(haystack: string, needle: string): number[] {
  const hits: number[] = [];
  if (needle.length === 0) return hits;
  let from = 0;
  for (;;) {
    const at = haystack.indexOf(needle, from);
    if (at === -1) break;
    hits.push(at);
    from = at + Math.max(1, needle.length);
  }
  return hits;
}

export function findAllRanges(haystack: string, needle: string): TextRange[] {
  return findAll(haystack, needle).map((start) => ({
    start,
    end: start + needle.length,
  }));
}

export function overlap(a: TextRange, b: TextRange): boolean {
  return a.start < b.end && b.start < a.end;
}

/** 生成 id：时间戳 + 计数器兜底，纯本地可预测 */
let idCounter = 0;
export function makeId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter.toString(36)}`;
}

export function sliceContext(
  text: string,
  start: number,
  end: number,
): { prefix: string; suffix: string } {
  return {
    prefix: text.slice(Math.max(0, start - CONTEXT_RADIUS), start),
    suffix: text.slice(end, Math.min(text.length, end + CONTEXT_RADIUS)),
  };
}

/**
 * 编辑距离（Levenshtein），用于失效锚点的重定位候选推荐。
 * 只在用户主动触发时运行，不参与自动定位决策。
 */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = row[0] as number;
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const tmp = row[j] as number;
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      row[j] = Math.min(
        (row[j] as number) + 1,
        (row[j - 1] as number) + 1,
        prev + cost,
      );
      prev = tmp;
    }
  }
  return row[b.length] as number;
}

/** 相似度 0~1 */
export function similarity(a: string, b: string): number {
  const longest = Math.max(a.length, b.length);
  if (longest === 0) return 1;
  return 1 - levenshtein(a, b) / longest;
}
