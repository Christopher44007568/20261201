import type { AppState, BranchId, EntryFieldKey, LabelEntry } from './types';

export type AffectedSource = 'published' | BranchId;

export interface AffectedEntry {
  entryId: string;
  source: AffectedSource;
  /** 命中的字段及出现次数 */
  hits: { field: EntryFieldKey; count: number }[];
  totalHits: number;
}

const TEXT_FIELDS: EntryFieldKey[] = ['titleZh', 'titleEn', 'bodyZh', 'bodyEn'];

function countOccurrences(text: string, needle: string, ignoreCase: boolean): number {
  if (!needle) return 0;
  const haystack = ignoreCase ? text.toLowerCase() : text;
  const target = ignoreCase ? needle.toLowerCase() : needle;
  let count = 0;
  let idx = 0;
  while ((idx = haystack.indexOf(target, idx)) !== -1) {
    count++;
    idx += target.length;
  }
  return count;
}

function scanEntry(entry: LabelEntry, zhNeedle: string, enNeedle: string) {
  const hits: AffectedEntry['hits'] = [];
  for (const field of TEXT_FIELDS) {
    const count =
      countOccurrences(entry[field], zhNeedle, false) +
      countOccurrences(entry[field], enNeedle, true);
    if (count > 0) hits.push({ field, count });
  }
  return hits;
}

/**
 * 术语变更后，扫描已发布基线与两个分支草稿，
 * 仅返回实际包含旧术语的条目，供逐条确认。
 */
export function findAffectedEntries(
  state: AppState,
  oldZh: string,
  oldEn: string,
): AffectedEntry[] {
  const zhNeedle = oldZh.trim();
  const enNeedle = oldEn.trim();
  if (!zhNeedle && !enNeedle) return [];
  const results: AffectedEntry[] = [];
  const push = (entry: LabelEntry, source: AffectedSource) => {
    const hits = scanEntry(entry, zhNeedle, enNeedle);
    if (hits.length > 0) {
      results.push({
        entryId: entry.id,
        source,
        hits,
        totalHits: hits.reduce((sum, h) => sum + h.count, 0),
      });
    }
  };
  for (const entry of Object.values(state.published)) push(entry, 'published');
  for (const branch of ['edit', 'review'] as const) {
    for (const draft of Object.values(state.branches[branch])) push(draft.entry, branch);
  }
  return results;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 英文替换保留句首大写习惯 */
function replaceEn(text: string, oldEn: string, newEn: string): string {
  const pattern = new RegExp(escapeRegExp(oldEn), 'gi');
  return text.replace(pattern, (matched) => {
    if (/^[A-Z]/.test(matched)) return newEn.charAt(0).toUpperCase() + newEn.slice(1);
    return newEn;
  });
}

/** 对单个条目文本执行替换（仅在用户确认该条目后调用） */
export function applyTermToEntry(
  entry: LabelEntry,
  oldZh: string,
  newZh: string,
  oldEn: string,
  newEn: string,
): LabelEntry {
  const next = { ...entry };
  for (const field of TEXT_FIELDS) {
    let text = next[field];
    if (oldZh.trim()) text = text.split(oldZh).join(newZh);
    if (oldEn.trim()) text = replaceEn(text, oldEn, newEn);
    next[field] = text;
  }
  return next;
}
