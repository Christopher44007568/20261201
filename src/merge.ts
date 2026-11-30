/** 合并结果计算、页码索引影响与下游引用追踪。 */
import type {
  AlignRow,
  Choice,
  Citation,
  Decision,
  Transcript,
} from './types.js';
import { flatten } from './align.js';

export interface MergedSentence {
  rowId: string;
  rowKind: AlignRow['kind'];
  text: string;
  speaker: string;
  page: number;
  source: 'A' | 'B';
  unintelligible: boolean;
  /** 所选用单元的 key（"A:p1:s1" 形式），用于引用追踪。 */
  originKey: string;
  /** 该行 A 侧同位单元的 key（无对应时为空）。 */
  aKey?: string;
  paraStart: boolean;
}

/** 行的有效选择：显式决定优先，否则按类型回退。 */
export function effectiveChoice(
  row: AlignRow,
  decisions: ReadonlyMap<string, Decision>,
): { choice: Choice; pending: boolean } {
  const d = decisions.get(row.id);
  if (d) return { choice: d.choice, pending: false };
  switch (row.kind) {
    case 'insert':
      return { choice: 'B', pending: true };
    case 'delete':
      return { choice: 'A', pending: true };
    case 'move':
      return { choice: 'B', pending: true };
    default:
      return { choice: 'A', pending: true };
  }
}

/** 由匹配行建立 A 下标 → B 下标的锚点映射（move 行除外）。 */
function anchorMap(rows: AlignRow[]): Map<number, number> {
  const map = new Map<number, number>();
  for (const r of rows) {
    if (
      r.kind !== 'move' &&
      r.aIndex !== undefined &&
      r.bIndex !== undefined
    ) {
      map.set(r.aIndex, r.bIndex);
    }
  }
  return map;
}

/** 把 A 侧下标插值到 B 坐标系，用于删除行与“放回原位”的移动行排序。 */
function bKeyForAIndex(aIdx: number, anchors: Map<number, number>): number {
  let lo: { a: number; b: number } | null = null;
  let hi: { a: number; b: number } | null = null;
  for (const [a, b] of anchors) {
    if (a < aIdx && (lo === null || a > lo.a)) lo = { a, b };
    if (a > aIdx && (hi === null || a < hi.a)) hi = { a, b };
  }
  if (lo && hi) {
    return lo.b + ((hi.b - lo.b) * (aIdx - lo.a)) / (hi.a - lo.a);
  }
  if (lo) return lo.b + (aIdx - lo.a) * 0.001 + 0.0005;
  if (hi) return hi.b - (hi.a - aIdx) * 0.001 - 0.0005;
  return aIdx;
}

interface EmitItem {
  key: number;
  seq: number;
  sentence: MergedSentence;
}

/** 计算合并后的句子序列。 */
export function buildMerged(
  rows: AlignRow[],
  decisions: ReadonlyMap<string, Decision>,
): MergedSentence[] {
  const anchors = anchorMap(rows);
  const items: EmitItem[] = [];
  let seq = 0;
  for (const row of rows) {
    const { choice } = effectiveChoice(row, decisions);
    if (choice === 'none') continue;
    const useA = choice === 'A';
    const units = useA ? row.a : row.b;
    if (units.length === 0) continue;
    let key: number;
    if (row.kind === 'move' && useA) {
      key = bKeyForAIndex(row.aIndex ?? 0, anchors);
    } else if (row.bIndex !== undefined) {
      key = row.bIndex;
    } else {
      key = bKeyForAIndex(row.aIndex ?? 0, anchors);
    }
    for (const u of units) {
      const pos = units.indexOf(u);
      const counterpart = useA ? row.b[pos] : row.a[pos];
      items.push({
        key,
        seq: seq++,
        sentence: {
          rowId: row.id,
          rowKind: row.kind,
          text: u.text,
          speaker: u.speaker,
          page: u.page,
          source: useA ? 'A' : 'B',
          unintelligible: u.unintelligible,
          originKey: u.key,
          aKey: useA ? u.key : counterpart?.key,
          paraStart: u.paraStart,
        },
      });
    }
  }
  items.sort((x, y) => x.key - y.key || x.seq - y.seq);
  return items.map((it) => it.sentence);
}

/** 单页影响明细。 */
export interface PageImpact {
  page: number;
  /** 基线 A 中该页、合并后页码发生变化的句子数。 */
  pageShifted: number;
  /** 合并后新进入该页的句子（来自 B 的新增或移动）。 */
  added: number;
  /** 基线 A 中该页、合并后被移除的句子数。 */
  removed: number;
}

/**
 * 计算合并对页码索引的影响（相对基线版本 A）。
 * 只有被改动行触及的页才会出现——局部改动只影响依赖页码。
 */
export function pageImpacts(
  rows: AlignRow[],
  decisions: ReadonlyMap<string, Decision>,
  baseline: Transcript,
): PageImpact[] {
  const basePage = new Map<string, number>();
  for (const u of flatten(baseline)) basePage.set(u.key, u.page);
  const merged = buildMerged(rows, decisions);
  const mergedKeys = new Set(merged.map((s) => s.originKey));
  const impacts = new Map<number, PageImpact>();
  const touch = (page: number): PageImpact => {
    let p = impacts.get(page);
    if (!p) {
      p = { page, pageShifted: 0, added: 0, removed: 0 };
      impacts.set(page, p);
    }
    return p;
  };
  for (const s of merged) {
    const old = basePage.get(s.originKey);
    if (old === undefined) {
      touch(s.page).added++; // B 侧新增进入合并
    } else if (old !== s.page) {
      touch(old).pageShifted++;
      touch(s.page).added++;
    }
  }
  for (const [key, page] of basePage) {
    if (!mergedKeys.has(key)) touch(page).removed++;
  }
  return [...impacts.values()].sort((a, b) => a.page - b.page);
}

export type CitationStatus =
  | 'unchanged' // 落点与页码均未变
  | 'page-shifted' // 同一句子落到了别的页
  | 'replaced' // 位置仍在，但基线文本被另一版本替换
  | 'removed'; // 基线句子在合并结果中消失

export interface CitationReport {
  citation: Citation;
  targetKey: string | null;
  targetText: string | null;
  mergedPage: number | null;
  status: CitationStatus;
}

/** 解析引用（页码 + 页内序号）在基线 A 中的目标句。 */
function resolveCitation(baseline: Transcript, c: Citation): string | null {
  const onPage = flatten(baseline).filter((u) => u.page === c.page);
  return onPage[c.ordinal - 1]?.key ?? null;
}

/** 检查下游引用在合并结果中的落点。 */
export function checkCitations(
  rows: AlignRow[],
  decisions: ReadonlyMap<string, Decision>,
  baseline: Transcript,
  citations: Citation[],
): CitationReport[] {
  const merged = buildMerged(rows, decisions);
  return citations.map((c) => {
    const key = resolveCitation(baseline, c);
    if (key === null) {
      return {
        citation: c,
        targetKey: null,
        targetText: null,
        mergedPage: null,
        status: 'removed' as const,
      };
    }
    const hit = merged.find((s) => s.aKey === key || s.originKey === key);
    if (!hit) {
      return {
        citation: c,
        targetKey: key,
        targetText: null,
        mergedPage: null,
        status: 'removed' as const,
      };
    }
    // 内容差异行选了另一版本 → 基线文本被替换
    if (hit.rowKind === 'content' && hit.originKey !== key) {
      return {
        citation: c,
        targetKey: key,
        targetText: hit.text,
        mergedPage: hit.page,
        status: 'replaced' as const,
      };
    }
    return {
      citation: c,
      targetKey: key,
      targetText: hit.text,
      mergedPage: hit.page,
      status: hit.page === c.page ? ('unchanged' as const) : ('page-shifted' as const),
    };
  });
}
