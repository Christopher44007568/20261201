import type { ConflictGroup, ExtractionHit } from '../types.js';

export interface Span {
  start: number;
  end: number;
}

/** Two spans conflict when their character ranges overlap (touching counts). */
export function spansOverlap(a: Span, b: Span): boolean {
  return a.start <= b.end && b.start <= a.end;
}

/**
 * Group overlapping hits per document using a deterministic sweep.
 * Hits are sorted by (start, end, ruleOrder, id); a new group opens
 * whenever a hit starts after the furthest end seen in the current group.
 * Singleton groups are dropped because a single hit is not a conflict.
 */
export function buildConflictGroups(hits: ExtractionHit[]): ConflictGroup[] {
  const byDoc = new Map<string, ExtractionHit[]>();
  for (const hit of hits) {
    const bucket = byDoc.get(hit.docId);
    if (bucket) {
      bucket.push(hit);
    } else {
      byDoc.set(hit.docId, [hit]);
    }
  }

  const groups: ConflictGroup[] = [];
  for (const [docId, docHits] of byDoc) {
    const sorted = [...docHits].sort(compareHits);
    let current: ExtractionHit[] = [];
    let groupEnd = -1;
    const flush = (): void => {
      if (current.length > 1) {
        const first = current[0];
        groups.push({
          id: `conflict_${docId}_${first.start.offset}_${first.end.offset}`,
          docId,
          hits: current,
        });
      }
    };
    for (const hit of sorted) {
      if (current.length > 0 && hit.start.offset > groupEnd) {
        flush();
        current = [];
      }
      current.push(hit);
      groupEnd = Math.max(groupEnd, hit.end.offset);
    }
    flush();
  }

  groups.sort((a, b) => {
    if (a.docId !== b.docId) {
      return a.docId < b.docId ? -1 : 1;
    }
    return a.hits[0].start.offset - b.hits[0].start.offset;
  });
  return groups;
}

/**
 * Annotate hits with conflict group ids and initial decision state.
 * Non-conflicting hits are confirmed immediately; conflicting hits are
 * marked pending unless auto-resolved by strict priority dominance.
 */
export function annotateConflicts(
  hits: ExtractionHit[],
  groups: ConflictGroup[],
): ExtractionHit[] {
  const groupById = new Map(groups.map((group) => [group.id, group]));
  for (const group of groups) {
    const highest = Math.max(...group.hits.map((hit) => hit.priority));
    const winners = group.hits.filter((hit) => hit.priority === highest);
    for (const hit of group.hits) {
      hit.conflictGroup = group.id;
      hit.decision = winners.length === 1 && winners[0].id === hit.id
        ? 'confirmed'
        : 'pending';
    }
  }
  for (const hit of hits) {
    if (!groupById.has(hit.conflictGroup ?? '')) {
      hit.conflictGroup = null;
      hit.decision = 'confirmed';
    }
  }
  return hits;
}

function compareHits(a: ExtractionHit, b: ExtractionHit): number {
  if (a.start.offset !== b.start.offset) {
    return a.start.offset - b.start.offset;
  }
  if (a.end.offset !== b.end.offset) {
    return a.end.offset - b.end.offset;
  }
  if (a.ruleOrder !== b.ruleOrder) {
    return a.ruleOrder - b.ruleOrder;
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
