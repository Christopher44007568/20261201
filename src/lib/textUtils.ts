import type { DocDocument, Paragraph } from './types';

/**
 * 归一化文本：统一空白与标点形态，用于“忽略格式差异”的匹配。
 * 不改变字符的相对顺序，只折叠空白、统一常见标点。
 */
export function normalizeText(input: string): string {
  return input
    .replace(/[ \t\u00A0\u3000]+/g, ' ')
    .replace(/\r\n?/g, '\n')
    .replace(/\s*\n\s*/g, '\n')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[—–]/g, '-')
    .trim();
}

/** 压缩为无空白、小写的比较串，用于宽松匹配 */
export function compactText(input: string): string {
  return normalizeText(input).replace(/\s+/g, '').toLowerCase();
}

export interface NormalizedMapping {
  normalized: string;
  /** mapToOriginal[j] = 归一化串第 j 个字符在原始串中的位置 */
  mapToOriginal: number[];
}

/**
 * 生成归一化文本及字符偏移映射。
 * 规则与 normalizeText 一致：标点替换、空白折叠为单个空格、去除首尾空白。
 */
export function buildNormalizedMapping(input: string): NormalizedMapping {
  const chars: string[] = [];
  const mapToOriginal: number[] = [];
  let lastWasSpace = true;

  for (let i = 0; i < input.length; i += 1) {
    let char = input[i];
    if (char === '\r') {
      if (input[i + 1] === '\n') continue;
      char = '\n';
    }
    if (char === '“' || char === '”') char = '"';
    else if (char === '‘' || char === '’') char = "'";
    else if (char === '—' || char === '–') char = '-';

    if (/\s/.test(char)) {
      if (!lastWasSpace) {
        chars.push(' ');
        mapToOriginal.push(i);
        lastWasSpace = true;
      }
      continue;
    }
    chars.push(char);
    mapToOriginal.push(i);
    lastWasSpace = false;
  }

  if (chars.length > 0 && chars[chars.length - 1] === ' ') {
    chars.pop();
    mapToOriginal.pop();
  }
  return { normalized: chars.join(''), mapToOriginal };
}

export interface ParagraphOffset {
  paragraph: Paragraph;
  /** 段落首字符在全文中的偏移 */
  start: number;
  /** 段落末尾（不含）在全文中的偏移 */
  end: number;
}

/** 段落以 \n 连接，计算每段在全文中的字符区间 */
export function buildParagraphOffsets(doc: DocDocument): ParagraphOffset[] {
  const offsets: ParagraphOffset[] = [];
  let cursor = 0;
  for (const paragraph of doc.paragraphs) {
    const start = cursor;
    const end = start + paragraph.text.length;
    offsets.push({ paragraph, start, end });
    cursor = end + 1; // 连接符 \n
  }
  return offsets;
}

export function getFullText(doc: DocDocument): string {
  return doc.paragraphs.map((p) => p.text).join('\n');
}

export function findParagraphAt(
  offsets: ParagraphOffset[],
  globalOffset: number,
): ParagraphOffset | null {
  for (const offset of offsets) {
    if (globalOffset >= offset.start && globalOffset < offset.end) {
      return offset;
    }
  }
  return null;
}

/**
 * 段落指纹：字符 3-gram 的多重集合。
 * 对段落内的局部增删改不敏感，适合判断“同一段落的修订版本”。
 */
export function paragraphFingerprint(text: string): Map<string, number> {
  const compact = compactText(text);
  const grams = new Map<string, number>();
  if (compact.length < 3) {
    if (compact.length > 0) grams.set(compact, 1);
    return grams;
  }
  for (let i = 0; i <= compact.length - 3; i += 1) {
    const gram = compact.slice(i, i + 3);
    grams.set(gram, (grams.get(gram) ?? 0) + 1);
  }
  return grams;
}

/** 两个 3-gram 多重集合的余弦相似度，范围 0-1 */
export function cosineSimilarity(
  a: Map<string, number>,
  b: Map<string, number>,
): number {
  if (a.size === 0 || b.size === 0) return 0;
  let dot = 0;
  for (const [key, countA] of a) {
    const countB = b.get(key);
    if (countB !== undefined) dot += countA * countB;
  }
  let normA = 0;
  let normB = 0;
  for (const count of a.values()) normA += count * count;
  for (const count of b.values()) normB += count * count;
  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  return denominator === 0 ? 0 : dot / denominator;
}

/**
 * 最长公共子序列长度（基于紧凑字符数组）。
 * 用于模糊匹配时衡量引用文本与候选串的亲缘度。
 */
export function lcsLength(a: string, b: string): number {
  if (a.length === 0 || b.length === 0) return 0;
  let prev = new Array<number>(b.length + 1).fill(0);
  let curr = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      if (a[i - 1] === b[j - 1]) {
        curr[j] = prev[j - 1] + 1;
      } else {
        curr[j] = Math.max(prev[j], curr[j - 1]);
      }
    }
    [prev, curr] = [curr, prev];
    curr.fill(0);
  }
  return prev[b.length];
}

/** LCS 归一化相似度：2*LCS / (|a|+|b|) */
export function lcsSimilarity(a: string, b: string): number {
  if (a.length === 0 && b.length === 0) return 1;
  const lcs = lcsLength(a, b);
  return (2 * lcs) / (a.length + b.length);
}

/** 在字符串中统计 needle 出现的全部位置 */
export function indexOfAll(haystack: string, needle: string): number[] {
  const positions: number[] = [];
  if (needle.length === 0) return positions;
  let from = 0;
  for (;;) {
    const found = haystack.indexOf(needle, from);
    if (found === -1) break;
    positions.push(found);
    from = found + Math.max(1, needle.length);
  }
  return positions;
}
