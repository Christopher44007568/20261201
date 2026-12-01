import type {
  ContractDoc,
  ContextCondition,
  Hit,
  HitSource,
  Rule,
  Section
} from './types';

export interface CompiledRule extends Rule {
  regexes: RegExp[];
  compileErrors: string[];
}

export function compileRule(rule: Rule): CompiledRule {
  const compileErrors: string[] = [];
  const regexes: RegExp[] = [];

  if (rule.matchMode === 'regex') {
    for (const source of rule.patterns) {
      if (source.trim() === '') continue;
      try {
        regexes.push(new RegExp(source, 'gmu'));
      } catch (err) {
        compileErrors.push(`${source}: ${(err as Error).message}`);
      }
    }
  } else {
    const words = rule.patterns.map((p) => p.trim()).filter(Boolean);
    if (words.length > 0) {
      const escaped = words.map(escapeRegExp).join('|');
      regexes.push(new RegExp(escaped, 'gmu'));
    }
  }

  return { ...rule, regexes, compileErrors };
}

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function ruleAppliesToSection(rule: Rule, section: Section): boolean {
  if (!rule.sectionRange) return true;
  const { start, end } = rule.sectionRange;
  const lo = Math.min(start, end);
  const hi = Math.max(start, end);
  return section.index >= lo && section.index <= hi;
}

function checkContext(
  doc: ContractDoc,
  matchStart: number,
  matchEnd: number,
  context: ContextCondition
): boolean {
  const windowText =
    context.position === 'before'
      ? doc.text.slice(Math.max(0, matchStart - context.windowChars), matchStart)
      : doc.text.slice(matchEnd, Math.min(doc.text.length, matchEnd + context.windowChars));

  const includeOk = context.include
    .filter((w) => w.trim() !== '')
    .every((word) => windowText.includes(word));
  const excludeHit = context.exclude
    .filter((w) => w.trim() !== '')
    .some((word) => windowText.includes(word));
  return includeOk && !excludeHit;
}

interface RawMatch {
  rule: CompiledRule;
  value: string;
  snippet: string;
  sectionIndex: number;
  start: number;
  end: number;
}

function findRawMatches(doc: ContractDoc, rules: Rule[]): RawMatch[] {
  const compiled = rules
    .filter((rule) => rule.enabled)
    .map(compileRule)
    .filter((rule) => rule.regexes.length > 0)
    .sort((a, b) => a.priority - b.priority);

  const raw: RawMatch[] = [];

  for (const rule of compiled) {
    for (const section of doc.sections) {
      if (!ruleAppliesToSection(rule, section)) continue;
      for (const regex of rule.regexes) {
        regex.lastIndex = 0;
        let match: RegExpExecArray | null;
        while ((match = regex.exec(section.content)) !== null) {
          if (match[0] === '') {
            regex.lastIndex += 1;
            continue;
          }
          const group = rule.captureGroup > 0 ? match[rule.captureGroup] : undefined;
          const value = (group ?? match[0]).trim();
          if (value === '') {
            continue;
          }
          const start = section.start + match.index;
          const end = start + match[0].length;
          if (rule.context && !checkContext(doc, start, end, rule.context)) {
            continue;
          }
          raw.push({
            rule,
            value,
            snippet: match[0],
            sectionIndex: section.index,
            start,
            end
          });
        }
      }
    }
  }

  return raw;
}

function overlaps(a: RawMatch, b: RawMatch): boolean {
  return a.start < b.end && b.start < a.end;
}

function fingerprintOf(
  fieldKey: string,
  sectionIndex: number,
  start: number,
  end: number,
  snippet: string
): string {
  return `${fieldKey}|${sectionIndex}|${start}|${end}|${snippet}`;
}

export interface RunResult {
  hits: Hit[];
  compileErrors: { ruleId: string; ruleName: string; errors: string[] }[];
}

export function runRules(doc: ContractDoc, rules: Rule[]): RunResult {
  const enabled = rules.filter((rule) => rule.enabled);
  const compiled = enabled.map(compileRule);
  const compileErrors = compiled
    .filter((rule) => rule.compileErrors.length > 0)
    .map((rule) => ({ ruleId: rule.id, ruleName: rule.name, errors: rule.compileErrors }));

  const raw = findRawMatches(doc, rules);

  const groups: RawMatch[][] = [];
  for (const item of raw) {
    let placed = false;
    for (const group of groups) {
      if (
        group[0].rule.fieldKey === item.rule.fieldKey &&
        group.some((member) => overlaps(member, item))
      ) {
        group.push(item);
        placed = true;
        break;
      }
    }
    if (!placed) groups.push([item]);
  }

  const hits: Hit[] = groups.map((group) => {
    const ordered = [...group].sort(
      (a, b) =>
        a.rule.priority - b.rule.priority ||
        a.rule.id.localeCompare(b.rule.id)
    );
    const winner = ordered[0];
    const seen = new Set<string>();
    const sources: HitSource[] = [];
    let rank = 0;
    for (const member of ordered) {
      if (seen.has(member.rule.id)) continue;
      seen.add(member.rule.id);
      rank += 1;
      sources.push({
        ruleId: member.rule.id,
        ruleName: member.rule.name,
        priority: member.rule.priority,
        rank
      });
    }
    const start = Math.min(...ordered.map((m) => m.start));
    const end = Math.max(...ordered.map((m) => m.end));

    return {
      id: `hit-${doc.id}-${winner.rule.fieldKey}-${start}-${end}`,
      docId: doc.id,
      fieldKey: winner.rule.fieldKey,
      value: winner.value,
      snippet: winner.snippet,
      sectionIndex: winner.sectionIndex,
      start,
      end,
      sources,
      winnerRuleId: winner.rule.id,
      status: 'pending',
      editedValue: null,
      note: '',
      fingerprint: fingerprintOf(
        winner.rule.fieldKey,
        winner.sectionIndex,
        start,
        end,
        winner.snippet
      )
    };
  });

  hits.sort((a, b) => a.start - b.start || a.fieldKey.localeCompare(b.fieldKey));
  return { hits, compileErrors };
}

export function makeFingerprint(
  hit: Pick<Hit, 'fieldKey' | 'sectionIndex' | 'start' | 'end' | 'snippet'>
): string {
  return fingerprintOf(hit.fieldKey, hit.sectionIndex, hit.start, hit.end, hit.snippet);
}
