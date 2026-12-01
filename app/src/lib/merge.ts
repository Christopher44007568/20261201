import type { Hit, Rule, ReviewStatus } from './types';
import { makeFingerprint, runRules } from './engine';

interface ReviewState {
  status: ReviewStatus;
  editedValue: string | null;
  note: string;
}

function reviewKey(hit: Pick<Hit, 'fingerprint'>): string {
  return hit.fingerprint;
}

export function indexReviewState(hits: Hit[]): Map<string, ReviewState> {
  const map = new Map<string, ReviewState>();
  for (const hit of hits) {
    map.set(reviewKey(hit), {
      status: hit.status,
      editedValue: hit.editedValue,
      note: hit.note
    });
  }
  return map;
}

/**
 * 全量重算后按内容指纹恢复人工复核状态；
 * 新命中默认 pending，未再命中的旧记录自然淘汰。
 */
export function mergeReviewState(fresh: Hit[], previous: Hit[]): Hit[] {
  const stateById = indexReviewState(previous);
  for (const hit of fresh) {
    const saved = stateById.get(reviewKey(hit));
    if (saved) {
      hit.status = saved.status;
      hit.editedValue = saved.editedValue;
      hit.note = saved.note;
    }
  }
  return fresh;
}

export interface RuleChangeImpact {
  /** 受影响而被重算的章节索引 */
  affectedSections: number[];
  hits: Hit[];
}

function sectionUnion(rule: Rule): number[] {
  if (!rule.sectionRange) return [];
  const lo = Math.min(rule.sectionRange.start, rule.sectionRange.end);
  const hi = Math.max(rule.sectionRange.start, rule.sectionRange.end);
  const out: number[] = [];
  for (let index = lo; index <= hi; index += 1) out.push(index);
  return out;
}

/**
 * 仅章节范围发生变化时的增量重算：
 * 旧范围与新范围的并集为受影响章节，只重算这些章节产生的命中，
 * 其它章节的命中连同复核状态原样保留。
 */
export function recalcSectionRangeChange(
  doc: Parameters<typeof runRules>[0],
  rules: Rule[],
  changedRule: Rule,
  oldRange: Rule['sectionRange'],
  previousHits: Hit[]
): RuleChangeImpact {
  const oldRule: Rule = { ...changedRule, sectionRange: oldRange };
  const affected = new Set<number>([...sectionUnion(oldRule), ...sectionUnion(changedRule)]);

  const unaffected = previousHits.filter((hit) => !affected.has(hit.sectionIndex));

  const fullFresh = runRules(doc, rules).hits;
  const recomputed = fullFresh.filter((hit) => affected.has(hit.sectionIndex));

  const merged = mergeReviewState(recomputed, previousHits);
  const hits = [...unaffected, ...merged].sort(
    (a, b) => a.start - b.start || a.fieldKey.localeCompare(b.fieldKey)
  );

  return { affectedSections: [...affected].sort((a, b) => a - b), hits };
}

/**
 * 规则内容（关键词/正则/上下文/优先级/启停）变化时的全量重算，
 * 仍通过指纹保留所有未变命中的复核状态。
 */
export function recalcAll(doc: Parameters<typeof runRules>[0], rules: Rule[], previousHits: Hit[]) {
  const result = runRules(doc, rules);
  return { ...result, hits: mergeReviewState(result.hits, previousHits) };
}

export function refreshFingerprint(hit: Hit): Hit {
  return { ...hit, fingerprint: makeFingerprint(hit) };
}
