import type {
  ContextConstraint,
  ExtractionRule,
  RuleValidation,
} from '../types.js';

let idCounter = 0;

/** Monotonic ids keep rule/hit ordering stable even within one millisecond. */
export function createId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter.toString(36)}`;
}

export function createRule(partial: Partial<ExtractionRule> = {}): ExtractionRule {
  return {
    id: partial.id ?? createId('rule'),
    label: partial.label ?? '新标签',
    type: partial.type ?? 'keyword',
    pattern: partial.pattern ?? '',
    flags: partial.flags ?? '',
    beforeContext: partial.beforeContext ?? null,
    afterContext: partial.afterContext ?? null,
    priority: partial.priority ?? 0,
    enabled: partial.enabled ?? true,
    createdAt: partial.createdAt ?? Date.now(),
  };
}

export function validateRule(rule: ExtractionRule): RuleValidation {
  const errors: string[] = [];
  if (!rule.label.trim()) {
    errors.push('标签名不能为空');
  }
  if (!rule.pattern.trim()) {
    errors.push('匹配内容不能为空');
  }
  if (rule.type === 'keyword') {
    const keywords = splitKeywords(rule.pattern);
    if (keywords.length === 0) {
      errors.push('至少需要一个关键词（用逗号或换行分隔）');
    }
  } else {
    try {
      new RegExp(rule.pattern, sanitizeFlags(rule.flags));
    } catch (error) {
      errors.push(`正则表达式无效：${(error as Error).message}`);
    }
  }
  for (const constraint of [rule.beforeContext, rule.afterContext]) {
    if (constraint && (!constraint.text.trim() || constraint.window <= 0)) {
      errors.push('前后文约束需要非空文本且窗口长度大于 0');
    }
  }
  return { ok: errors.length === 0, errors };
}

export function splitKeywords(pattern: string): string[] {
  return pattern
    .split(/[,\n\r]+/)
    .map((keyword) => keyword.trim())
    .filter((keyword) => keyword.length > 0);
}

/** Drop flags that would change match semantics or break iteration. */
export function sanitizeFlags(flags: string): string {
  const allowed = new Set(['i', 'm', 's', 'u', 'v', 'd']);
  return Array.from(new Set(flags.split('')))
    .filter((flag) => allowed.has(flag))
    .join('');
}

/**
 * Deterministic rule order: enabled rules first, then higher priority,
 * then earlier creation time, then id. Equal rule sets always produce
 * the same ordering regardless of object insertion order.
 */
export function orderRules(rules: ExtractionRule[]): ExtractionRule[] {
  return [...rules]
    .filter((rule) => rule.enabled)
    .sort((a, b) => {
      if (b.priority !== a.priority) {
        return b.priority - a.priority;
      }
      if (a.createdAt !== b.createdAt) {
        return a.createdAt - b.createdAt;
      }
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
}

export interface RawMatch {
  start: number;
  end: number;
  match: string;
}

/** Iterate keyword or regex matches without allocating substrings up front. */
export function findRawMatches(rule: ExtractionRule, text: string): RawMatch[] {
  if (rule.type === 'keyword') {
    return findKeywordMatches(rule, text);
  }
  return findRegexMatches(rule, text);
}

function findKeywordMatches(rule: ExtractionRule, text: string): RawMatch[] {
  const caseInsensitive = rule.flags.includes('i');
  const haystack = caseInsensitive ? text.toLowerCase() : text;
  const matches: RawMatch[] = [];
  for (const keyword of splitKeywords(rule.pattern)) {
    const needle = caseInsensitive ? keyword.toLowerCase() : keyword;
    if (needle.length === 0) {
      continue;
    }
    let from = 0;
    while (from <= haystack.length - needle.length) {
      const found = haystack.indexOf(needle, from);
      if (found === -1) {
        break;
      }
      matches.push({
        start: found,
        end: found + needle.length,
        match: text.slice(found, found + needle.length),
      });
      from = found + Math.max(1, needle.length);
    }
  }
  return matches;
}

function findRegexMatches(rule: ExtractionRule, text: string): RawMatch[] {
  const flags = `${sanitizeFlags(rule.flags)}g`;
  const regex = new RegExp(rule.pattern, Array.from(new Set(flags)).join(''));
  const matches: RawMatch[] = [];
  let execResult: RegExpExecArray | null;
  while ((execResult = regex.exec(text)) !== null) {
    const match = execResult[0];
    const start = execResult.index;
    matches.push({ start, end: start + match.length, match });
    if (match.length === 0) {
      regex.lastIndex += 1;
    }
  }
  return matches;
}

/** Check a before/after context constraint against one candidate hit. */
export function contextMatches(
  constraint: ContextConstraint,
  text: string,
  start: number,
  end: number,
): boolean {
  const caseInsensitive = constraint.text !== constraint.text.toLowerCase();
  if (constraint.scope === 'before') {
    const windowStart = Math.max(0, start - constraint.window);
    const slice = text.slice(windowStart, start);
    return caseInsensitive
      ? slice.toLowerCase().includes(constraint.text.toLowerCase())
      : slice.includes(constraint.text);
  }
  const windowEnd = Math.min(text.length, end + constraint.window);
  const slice = text.slice(end, windowEnd);
  return caseInsensitive
    ? slice.toLowerCase().includes(constraint.text.toLowerCase())
    : slice.includes(constraint.text);
}
