import { annotateConflicts, buildConflictGroups } from './conflicts.js';
import {
  contextMatches,
  findRawMatches,
  orderRules,
} from './rules.js';
import { CorpusIndex } from './textIndex.js';
import type {
  CorpusDocument,
  ExtractionHit,
  ExtractionRule,
  ProgressEvent,
  RunResult,
} from '../types.js';

/** Cooperative yield: keeps the UI responsive on large local corpora. */
function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

export interface EngineOptions {
  onProgress?: (event: ProgressEvent) => void;
  /** Documents processed between event-loop yields. */
  chunkSize?: number;
  now?: () => number;
}

/**
 * Runs one extraction pass.
 *
 * Determinism guarantees for the same rule set and corpus:
 *  - rules are ordered by priority/createdAt/id, never by insertion order;
 *  - hits are sorted by doc order, offsets, rule order and hit id;
 *  - conflict groups are rebuilt from offsets only.
 */
export async function runExtraction(
  docs: CorpusDocument[],
  rules: ExtractionRule[],
  signal: AbortSignal,
  options: EngineOptions = {},
): Promise<RunResult> {
  const startedAt = (options.now ?? Date.now)();
  const orderedRules = orderRules(rules);
  const index = new CorpusIndex(docs);
  const hits: ExtractionHit[] = [];
  const chunkSize = options.chunkSize ?? 25;
  let processed = 0;

  try {
    for (const doc of docs) {
      if (signal.aborted) {
        return finish(hits, true, startedAt, orderedRules, index, options);
      }
      collectFromDocument(doc, orderedRules, index, hits);
      processed += 1;
      if (processed % chunkSize === 0) {
        options.onProgress?.({
          processedDocs: processed,
          totalDocs: docs.length,
          hits: hits.length,
          cancelled: false,
        });
        await yieldToEventLoop();
        if (signal.aborted) {
          return finish(hits, true, startedAt, orderedRules, index, options);
        }
      }
    }

    sortHits(hits);
    const groups = buildConflictGroups(hits);
    annotateConflicts(hits, groups);
    return finish(hits, false, startedAt, orderedRules, index, options);
  } catch (error) {
    index.clear();
    throw error;
  }
}

function finish(
  hits: ExtractionHit[],
  cancelled: boolean,
  startedAt: number,
  orderedRules: ExtractionRule[],
  index: CorpusIndex,
  options: EngineOptions,
): RunResult {
  index.clear();
  options.onProgress?.({
    processedDocs: 0,
    totalDocs: 0,
    hits: hits.length,
    cancelled,
  });
  return {
    hits,
    cancelled,
    elapsedMs: (options.now ?? Date.now)() - startedAt,
    appliedRuleIds: orderedRules.map((rule) => rule.id),
  };
}

function collectFromDocument(
  doc: CorpusDocument,
  orderedRules: ExtractionRule[],
  index: CorpusIndex,
  sink: ExtractionHit[],
): void {
  const lineIndex = index.get(doc.id);
  orderedRules.forEach((rule, ruleOrder) => {
    const rawMatches = findRawMatches(rule, doc.text);
    for (const raw of rawMatches) {
      if (
        rule.beforeContext &&
        !contextMatches(rule.beforeContext, doc.text, raw.start, raw.end)
      ) {
        continue;
      }
      if (
        rule.afterContext &&
        !contextMatches(rule.afterContext, doc.text, raw.start, raw.end)
      ) {
        continue;
      }
      sink.push({
        id: `hit_${doc.id}_${raw.start}_${raw.end}_${ruleOrder}`,
        ruleId: rule.id,
        label: rule.label,
        docId: doc.id,
        docName: doc.name,
        start: lineIndex.positionAt(raw.start),
        end: lineIndex.positionAt(raw.end),
        match: raw.match,
        evidence: lineIndex.evidence(raw.start, raw.end),
        priority: rule.priority,
        ruleOrder,
        conflictGroup: null,
        decision: 'confirmed',
      });
    }
  });
}

/** Full deterministic ordering used for every result list and export. */
export function sortHits(hits: ExtractionHit[]): void {
  hits.sort((a, b) => {
    if (a.docId !== b.docId) {
      return a.docId < b.docId ? -1 : 1;
    }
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
  });
}
