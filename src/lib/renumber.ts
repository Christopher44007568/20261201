import { parseHeadings, parseReferences, computeLineStarts } from './parse';
import { assignNewNumbers, resolveReferences } from './analyze';
import { toChineseNumeral } from './numerals';
import type {
  AnalysisResult, Change, Heading, Level, LevelFormatConfig, NumberFormat, Reference,
} from './types';

/** 层级在引用语境下应使用的数字风格。 */
function referenceNumeralStyle(level: Level, formats: LevelFormatConfig): 'chinese' | 'arabic' {
  const f = formats[level] as NumberFormat;
  switch (f) {
    case 'chinese':
    case 'paren-chinese':
    case 'paren-chinese-full':
    case 'dunhao-chinese':
      return 'chinese';
    default:
      return 'arabic';
  }
}

function formatNumeral(n: number, style: 'chinese' | 'arabic'): string {
  return style === 'chinese' ? toChineseNumeral(n) : String(n);
}

/** 渲染标题的新编号 token（含“第…章”“（一）”等完整包装）。 */
export function renderHeadingToken(h: Heading, formats: LevelFormatConfig): string {
  const f = formats[h.level] as NumberFormat;
  const n = h.newNumber;
  switch (f) {
    case 'chinese':
      return `第${toChineseNumeral(n)}${unitOf(h.level)}`;
    case 'arabic':
      return `第${n}${unitOf(h.level)}`;
    case 'paren-chinese':
      return `（${toChineseNumeral(n)}）`;
    case 'paren-chinese-full':
      return `第（${toChineseNumeral(n)}）款`;
    case 'paren-arabic':
      return `（${n}）`;
    case 'dot-arabic':
      return `${n}.`;
    case 'dunhao-arabic':
      return `${n}、`;
    case 'dunhao-chinese':
      return `${toChineseNumeral(n)}、`;
  }
}

function unitOf(level: Level): string {
  return level === 'chapter' ? '章' : level === 'section' ? '节' : '条';
}

/** 渲染引用的新文本：保留原引用包装（第X条/第（X）款），仅替换数字。 */
export function renderReferenceToken(r: Reference, formats: LevelFormatConfig): string {
  if (!r.target) return r.raw;
  const style = referenceNumeralStyle(r.level, formats);
  const numeral = formatNumeral(r.target.newNumber, style);
  // 保留原包装字符：第…[章节条款项]，可能带括号
  return r.raw.replace(/[0-9零一二两三四五六七八九十百千]+/, numeral);
}

/** 完整分析：解析 → 编号 → 引用解析 → 生成变更与预览文本。 */
export function analyze(text: string, formats: LevelFormatConfig): AnalysisResult {
  const headings = parseHeadings(text);
  const references = parseReferences(text, headings);
  const numberIssues = assignNewNumbers(headings);
  const refIssues = resolveReferences(references, headings);

  const changes: Change[] = [];
  for (const h of headings) {
    const after = renderHeadingToken(h, formats);
    if (after !== h.raw) {
      changes.push({
        kind: 'heading', level: h.level, line: h.line, column: h.start + 1,
        before: h.raw, after,
      });
    }
  }
  for (const r of references) {
    if (!r.target) continue;
    const after = renderReferenceToken(r, formats);
    if (after !== r.raw) {
      changes.push({
        kind: 'reference', level: r.level, line: r.line, column: r.start + 1,
        before: r.raw, after,
      });
    }
  }
  changes.sort((a, b) => a.line - b.line || a.column - b.column);
  const previewText = applyChanges(text, changes);
  const issues = [...numberIssues, ...refIssues].sort(
    (a, b) => a.line - b.line || a.column - b.column,
  );
  return { headings, references, issues, previewText, changes };
}

/** 将变更应用到文本（按行列定位，行内从后往前替换保证偏移稳定）。 */
export function applyChanges(text: string, changes: Change[]): string {
  const lines = text.split('\n');
  const byLine = new Map<number, Change[]>();
  for (const c of changes) {
    const list = byLine.get(c.line) ?? [];
    list.push(c);
    byLine.set(c.line, list);
  }
  for (const [lineNo, list] of byLine) {
    let line = lines[lineNo - 1];
    const sorted = [...list].sort((a, b) => b.column - a.column);
    for (const c of sorted) {
      const col = c.column - 1;
      if (line.slice(col, col + c.before.length) !== c.before) {
        throw new Error(`第${lineNo}行变更定位失败：期望“${c.before}”`);
      }
      line = line.slice(0, col) + c.after + line.slice(col + c.before.length);
    }
    lines[lineNo - 1] = line;
  }
  return lines.join('\n');
}

export { computeLineStarts };
