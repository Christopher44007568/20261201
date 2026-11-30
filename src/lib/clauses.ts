import { normalize, similarity, splitSentences } from './text';

export interface Clause {
  /** 文档内序号（按出现顺序） */
  index: number;
  /** 条款标题行（可能为空，如前言部分） */
  heading: string;
  /** 标题+正文全部句子 */
  sentences: string[];
  fullText: string;
}

const HEADING_RE =
  /^\s*(第\s*[0-9一二三四五六七八九十百千]+\s*[条章]|(article|section|clause)\s+\d+|\d+(\.\d+)*\s*[.、)）]|[一二三四五六七八九十]+[、.])/i;

function isHeading(line: string): boolean {
  return HEADING_RE.test(line) && line.length < 120;
}

/** 把合同全文解析为条款列表。无标题的前言归入 index 0 的“前言”条款。 */
export function parseClauses(text: string): Clause[] {
  const lines = text.split(/\r?\n/);
  const clauses: Clause[] = [];
  let current: { heading: string; body: string[] } | null = null;

  const flush = () => {
    if (!current) return;
    const bodyText = current.body.join('\n').trim();
    const sentences = [
      ...(current.heading ? [current.heading] : []),
      ...splitSentences(bodyText),
    ];
    const fullText = [current.heading, bodyText].filter(Boolean).join('\n');
    clauses.push({
      index: clauses.length,
      heading: current.heading,
      sentences,
      fullText,
    });
    current = null;
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (isHeading(line)) {
      flush();
      current = { heading: line, body: [] };
    } else if (current) {
      current.body.push(line);
    } else {
      current = { heading: '', body: [line] };
    }
  }
  flush();
  return clauses;
}

export interface ClauseMatch {
  baseIndex: number; // -1 表示基线中不存在（新增）
  sideIndex: number; // -1 表示该稿中不存在（删除）
  score: number;
}

export const MATCH_THRESHOLD = 0.3;

/**
 * 以内容相似度贪心匹配两份条款列表。
 * 与条款出现顺序无关，因此条款调序不会被误判为整篇删除+新增。
 */
export function matchClauses(base: Clause[], side: Clause[]): ClauseMatch[] {
  const pairs: { b: number; s: number; score: number }[] = [];
  for (let b = 0; b < base.length; b++) {
    for (let s = 0; s < side.length; s++) {
      const score = similarity(base[b].fullText, side[s].fullText);
      if (score >= MATCH_THRESHOLD) pairs.push({ b, s, score });
    }
  }
  pairs.sort((x, y) => y.score - x.score);
  const usedB = new Set<number>();
  const usedS = new Set<number>();
  const matches: ClauseMatch[] = [];
  for (const p of pairs) {
    if (usedB.has(p.b) || usedS.has(p.s)) continue;
    usedB.add(p.b);
    usedS.add(p.s);
    matches.push({ baseIndex: p.b, sideIndex: p.s, score: p.score });
  }
  for (let b = 0; b < base.length; b++) {
    if (!usedB.has(b)) matches.push({ baseIndex: b, sideIndex: -1, score: 0 });
  }
  for (let s = 0; s < side.length; s++) {
    if (!usedS.has(s)) matches.push({ baseIndex: -1, sideIndex: s, score: 0 });
  }
  return matches;
}

/** 两个新增条款之间是否对应同一新增内容（用于三方视图合并 A/B 各自新增的条款） */
export function sameContent(a: Clause, b: Clause): boolean {
  return similarity(a.fullText, b.fullText) >= MATCH_THRESHOLD || normalize(a.fullText) === normalize(b.fullText);
}
