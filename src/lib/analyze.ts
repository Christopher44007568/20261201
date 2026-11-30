import type { Heading, Issue, Level, Reference } from './types';
import { LEVEL_LABEL, LEVEL_ORDER } from './types';

function levelDepth(level: Level): number {
  return LEVEL_ORDER.indexOf(level);
}

/** 条、章为全局连续编号；节随章重置；款随条重置；项随款重置。 */
const GLOBAL_SCOPE: ReadonlySet<Level> = new Set(['chapter', 'article']);

/**
 * 按文档顺序为标题分配连续新编号，并检测跳号 / 重复号 / 乱序。
 * 作用域由“直属上级标题的索引链”唯一确定，重复的上级编号不会混淆作用域。
 */
export function assignNewNumbers(headings: Heading[]): Issue[] {
  const issues: Issue[] = [];
  const counters = new Map<Level, number>();
  const scopeKeys = new Map<Level, string>();
  const seenNumbers = new Map<Level, number[]>();
  const ancestorIndex: number[] = [];

  headings.forEach((h, idx) => {
    const depth = levelDepth(h.level);
    ancestorIndex.length = depth;
    ancestorIndex[depth] = idx;
    // 清理更深层级状态
    for (const l of LEVEL_ORDER) {
      if (levelDepth(l) > depth && !GLOBAL_SCOPE.has(l)) {
        counters.delete(l);
        scopeKeys.delete(l);
        seenNumbers.delete(l);
      }
    }
    const scope = GLOBAL_SCOPE.has(h.level)
      ? 'global'
      : ancestorIndex.slice(0, depth).join(',');
    if (scopeKeys.get(h.level) !== scope) {
      scopeKeys.set(h.level, scope);
      counters.set(h.level, 0);
      seenNumbers.set(h.level, []);
    }
    const expected = (counters.get(h.level) ?? 0) + 1;
    counters.set(h.level, expected);
    h.newNumber = expected;

    const seen = seenNumbers.get(h.level)!;
    const label = LEVEL_LABEL[h.level];
    if (seen.includes(h.oldNumber)) {
      issues.push({
        kind: 'duplicate',
        level: h.level,
        line: h.line,
        column: h.start + 1,
        raw: h.raw,
        message: `重复号：${label}编号“${h.raw}”在同一作用域内重复出现`,
      });
    } else if (h.oldNumber < expected) {
      issues.push({
        kind: 'disorder',
        level: h.level,
        line: h.line,
        column: h.start + 1,
        raw: h.raw,
        message: `编号乱序：此处按顺序应为第${expected}${label}，原文为第${h.oldNumber}${label}`,
      });
    } else if (h.oldNumber > expected) {
      const missing = expected === h.oldNumber - 1
        ? `第${expected}${label}`
        : `第${expected}至${h.oldNumber - 1}${label}`;
      issues.push({
        kind: 'gap',
        level: h.level,
        line: h.line,
        column: h.start + 1,
        raw: h.raw,
        message: `跳号：缺少${missing}（对应条款可能已删除）`,
      });
    }
    seen.push(h.oldNumber);
  });
  return issues;
}

/** 解析引用目标：按原文编号与上下文路径匹配标题，无法匹配即为“删除条款”引用。 */
export function resolveReferences(
  references: Reference[],
  headings: Heading[],
): Issue[] {
  const issues: Issue[] = [];
  for (const r of references) {
    const target = findTarget(r, headings);
    r.target = target;
    if (!target) {
      issues.push({
        kind: 'dangling',
        level: r.level,
        line: r.line,
        column: r.start + 1,
        raw: r.raw,
        message: `引用不存在的${LEVEL_LABEL[r.level]}“${r.raw}”（目标条款可能已删除）`,
      });
    }
  }
  return issues;
}

function findTarget(r: Reference, headings: Heading[]): Heading | null {
  const candidates = headings.filter(
    (h) => h.level === r.level && h.oldNumber === r.oldNumber,
  );
  if (candidates.length === 0) return null;
  if (r.contextPath.length > 0) {
    const matched = candidates.find((h) =>
      r.contextPath.every(
        (ctx) => h.path[levelDepth(ctx.level)] === ctx.number,
      ),
    );
    if (matched) return matched;
  }
  if (r.level === 'paragraph' || r.level === 'item') {
    const enclosing = nearestEnclosing(r, headings);
    if (enclosing) {
      const prefix = enclosing.path.join('.');
      const matched = candidates.find(
        (h) => h.path.slice(0, enclosing.path.length).join('.') === prefix,
      );
      if (matched) return matched;
    }
    return null;
  }
  return candidates[0];
}

function nearestEnclosing(r: Reference, headings: Heading[]): Heading | null {
  let best: Heading | null = null;
  for (const h of headings) {
    if (h.line > r.line || (h.line === r.line && h.start >= r.start)) break;
    if (h.level === 'article' || h.level === 'paragraph') best = h;
  }
  return best;
}
