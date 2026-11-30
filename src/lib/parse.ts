import { parseNumber } from './numerals';
import type { Heading, Level, Reference } from './types';
import { LEVEL_ORDER } from './types';

const NUM = '[0-9零一二两三四五六七八九十百千]+';

interface RawMatch {
  level: Level;
  numText: string;
  line: number;
  start: number;
  end: number;
  raw: string;
}

const HEADING_RE = new RegExp(
  `^[ \\t]*第(${NUM})(章|节|条)` +
  `|^[ \\t]*[（(](${NUM})[）)]` +
  `|^[ \\t]*(${NUM})[、.]`,
  'gm',
);

const UNIT_TO_LEVEL: Record<string, Level> = { 章: 'chapter', 节: 'section', 条: 'article' };

function levelDepth(level: Level): number {
  return LEVEL_ORDER.indexOf(level);
}

/**
 * 解析文档，识别全部标题（章/节/条/款/项）。
 * 款、项的消歧规则：
 *  - “第X章/节/条”无歧义；
 *  - “（X）”：当前已处于“款”内则视为“项”，否则视为“款”；
 *  - “X.” / 阿拉伯“X、”视为“项”；中文“X、”按上下文视为“款”或“项”。
 */
export function parseHeadings(text: string): Heading[] {
  const lineStarts = computeLineStarts(text);
  const matches: RawMatch[] = [];
  let m: RegExpExecArray | null;
  HEADING_RE.lastIndex = 0;
  while ((m = HEADING_RE.exec(text)) !== null) {
    const offset = m.index;
    const line = lineOf(lineStarts, offset);
    const lineStart = lineStarts[line - 1];
    const indent = m[0].length - m[0].replace(/^[ \t]+/, '').length;
    const col = offset - lineStart + indent;
    const raw = m[0].slice(indent);
    if (m[1] !== undefined) {
      matches.push({
        level: UNIT_TO_LEVEL[m[2]],
        numText: m[1],
        line,
        start: col,
        end: col + raw.length,
        raw,
      });
    } else if (m[3] !== undefined) {
      matches.push({
        level: 'paragraph', // 稍后按上下文修正
        numText: m[3],
        line,
        start: col,
        end: col + raw.length,
        raw,
      });
    } else if (m[4] !== undefined) {
      const isArabic = /^\d+$/.test(m[4]);
      const sep = m[0].slice(-1);
      matches.push({
        level: isArabic || sep === '.' ? 'item' : 'paragraph',
        numText: m[4],
        line,
        start: col,
        end: col + raw.length,
        raw,
      });
    }
  }
  return buildHierarchy(matches);
}

function buildHierarchy(matches: RawMatch[]): Heading[] {
  const headings: Heading[] = [];
  // 当前各层级最新编号路径
  const counters: Partial<Record<Level, number>> = {};
  // 当前打开的“款”的数字风格（用于同款式连续编号判定为同级款）
  let openParagraphStyle: 'chinese' | 'arabic' | null = null;
  for (const m of matches) {
    let level = m.level;
    const paragraphDepth = levelDepth('paragraph');
    const deepest = Math.max(
      -1,
      ...LEVEL_ORDER.filter((l) => counters[l] !== undefined).map(levelDepth),
    );
    const style: 'chinese' | 'arabic' = /^\d+$/.test(m.numText) ? 'arabic' : 'chinese';
    if (level === 'paragraph') {
      if (deepest >= paragraphDepth && openParagraphStyle !== null) {
        // 已处于款内：同款式数字视为同级款（兄弟），异款式视为项
        if (style !== openParagraphStyle) level = 'item';
      }
    } else if (level === 'item' && deepest < paragraphDepth) {
      // 没有款上下文时，“（一）”仍按款处理；阿拉伯“1.”保持为项
      if (m.raw.startsWith('（') || m.raw.startsWith('(')) level = 'paragraph';
    }
    const oldNumber = parseNumber(m.numText);
    if (oldNumber === null) continue;
    const depth = levelDepth(level);
    // 截断更深层级计数
    for (const l of LEVEL_ORDER) {
      if (levelDepth(l) > depth) delete counters[l];
    }
    counters[level] = oldNumber;
    if (levelDepth(level) < paragraphDepth) openParagraphStyle = null;
    if (level === 'paragraph') openParagraphStyle = style;
    const path = LEVEL_ORDER.filter((l) => levelDepth(l) <= depth).map(
      (l) => counters[l] ?? 0,
    );
    headings.push({
      level,
      oldNumber,
      newNumber: oldNumber,
      line: m.line,
      start: m.start,
      end: m.end,
      raw: m.raw,
      path,
    });
  }
  return headings;
}

const REF_RE = new RegExp(`第[（(]?(${NUM})[）)]?(章|节|条|款|项)`, 'g');

/** 解析正文中的交叉引用（排除标题自身的编号 token）。 */
export function parseReferences(text: string, headings: Heading[]): Reference[] {
  const lineStarts = computeLineStarts(text);
  const headingTokens = new Set(headings.map((h) => `${h.line}:${h.start}`));
  const refs: Reference[] = [];
  let m: RegExpExecArray | null;
  REF_RE.lastIndex = 0;
  while ((m = REF_RE.exec(text)) !== null) {
    const line = lineOf(lineStarts, m.index);
    const col = m.index - lineStarts[line - 1];
    if (headingTokens.has(`${line}:${col}`)) continue; // 标题自身
    const oldNumber = parseNumber(m[1]);
    if (oldNumber === null) continue;
    refs.push({
      level: UNIT_TO_LEVEL[m[2]] ?? (m[2] === '款' ? 'paragraph' : 'item'),
      oldNumber,
      line,
      start: col,
      end: col + m[0].length,
      raw: m[0],
      contextPath: [],
      target: null,
    });
  }
  return chainReferences(refs);
}

/** 处理“第五条第二款”这类链式引用：后一段继承前一段的路径上下文。 */
function chainReferences(refs: Reference[]): Reference[] {
  const sorted = [...refs].sort((a, b) => a.line - b.line || a.start - b.start);
  for (let i = 0; i < sorted.length; i++) {
    const r = sorted[i];
    const prev = sorted[i - 1];
    if (
      prev &&
      prev.line === r.line &&
      prev.end === r.start &&
      LEVEL_ORDER.indexOf(prev.level) < LEVEL_ORDER.indexOf(r.level)
    ) {
      r.contextPath = [...prev.contextPath, { level: prev.level, number: prev.oldNumber }];
    }
  }
  return refs;
}

export function computeLineStarts(text: string): number[] {
  const starts = [0];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\n') starts.push(i + 1);
  }
  return starts;
}

function lineOf(lineStarts: number[], offset: number): number {
  let lo = 0;
  let hi = lineStarts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (lineStarts[mid] <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}
