/** 文本规范化与句子级对齐工具 */

/** 去掉条款编号（如“第三条”“3.”“Article 2”），便于跨文档比较内容 */
export function stripClauseNumbering(text: string): string {
  return text
    .replace(/^\s*第\s*[0-9一二三四五六七八九十百千]+\s*[条章节款]/, '')
    .replace(/^\s*(article|section|clause)?\s*\d+(\.\d+)*\s*[.、)）:：]?\s*/i, '')
    .trim();
}

/** 比较用规范化：去编号、去空白、统一标点大小写 */
export function normalize(text: string): string {
  return stripClauseNumbering(text)
    .toLowerCase()
    .replace(/[，]/g, ',')
    .replace(/[。]/g, '.')
    .replace(/[；]/g, ';')
    .replace(/[：]/g, ':')
    .replace(/[（）]/g, '')
    .replace(/\s+/g, '');
}

/** 字符二元组集合，用于相似度 */
function bigrams(s: string): Set<string> {
  const set = new Set<string>();
  for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
  if (s.length === 1) set.add(s);
  return set;
}

/**  Dice 系数相似度，0~1 */
export function similarity(a: string, b: string): number {
  const na = normalize(a);
  const nb = normalize(b);
  if (!na.length || !nb.length) return na === nb ? 1 : 0;
  if (na === nb) return 1;
  const sa = bigrams(na);
  const sb = bigrams(nb);
  let inter = 0;
  for (const g of sa) if (sb.has(g)) inter++;
  return (2 * inter) / (sa.size + sb.size);
}

/** 把条款正文切分为句子（保留标点），过滤空白 */
export function splitSentences(text: string): string[] {
  const parts = text
    .split(/(?<=[。！？；;.!?])|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  return parts;
}

export interface AlignOp {
  type: 'equal' | 'delete' | 'insert';
  baseIndex?: number;
  sideIndex?: number;
}

/** 基于 LCS 的句子对齐（按规范化文本判等） */
export function alignSentences(base: string[], side: string[]): AlignOp[] {
  const nb = base.map(normalize);
  const ns = side.map(normalize);
  const m = nb.length;
  const n = ns.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] =
        nb[i] === ns[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const ops: AlignOp[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (nb[i] === ns[j]) {
      ops.push({ type: 'equal', baseIndex: i, sideIndex: j });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ type: 'delete', baseIndex: i });
      i++;
    } else {
      ops.push({ type: 'insert', sideIndex: j });
      j++;
    }
  }
  while (i < m) ops.push({ type: 'delete', baseIndex: i++ });
  while (j < n) ops.push({ type: 'insert', sideIndex: j++ });
  return ops;
}

/** 变更块：基线 [baseStart, baseEnd) 被替换为 side 的 sideItems */
export interface Hunk {
  baseStart: number;
  baseEnd: number;
  sideItems: string[];
}

/** 把对齐结果压缩为变更块（连续的删/增合并为一个替换块） */
export function hunksFromAlignment(
  base: string[],
  side: string[],
  ops: AlignOp[],
): Hunk[] {
  const hunks: Hunk[] = [];
  let i = 0;
  while (i < ops.length) {
    if (ops[i].type === 'equal') {
      i++;
      continue;
    }
    const baseStart =
      ops[i].type === 'delete'
        ? (ops[i].baseIndex as number)
        : ops[i].baseIndex !== undefined
          ? (ops[i].baseIndex as number)
          : nextBaseIndex(ops, i, base.length);
    let baseEnd = baseStart;
    const sideItems: string[] = [];
    while (i < ops.length && ops[i].type !== 'equal') {
      const op = ops[i];
      if (op.type === 'delete') baseEnd = (op.baseIndex as number) + 1;
      if (op.type === 'insert') sideItems.push(side[op.sideIndex as number]);
      i++;
    }
    hunks.push({ baseStart, baseEnd, sideItems });
  }
  return hunks;
}

function nextBaseIndex(ops: AlignOp[], from: number, total: number): number {
  for (let k = from; k < ops.length; k++) {
    if (ops[k].baseIndex !== undefined) return ops[k].baseIndex as number;
  }
  return total;
}
