import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CorpusStore } from '../src/core/corpus.ts';
import { buildConflictGroups } from '../src/core/conflicts.ts';
import { runExtraction, sortHits } from '../src/core/engine.ts';
import { hitsToCsv, hitsToJson } from '../src/core/export.ts';
import { LineIndex } from '../src/core/textIndex.ts';
import { createRule } from '../src/core/rules.ts';
import type { CorpusDocument, ExtractionRule } from '../src/types.ts';

const docs: CorpusDocument[] = [
  {
    id: 'doc1',
    name: 'log-a.txt',
    text: 'ERROR disk full\nWARN memory high\nERROR retry failed',
  },
  {
    id: 'doc2',
    name: 'log-b.txt',
    text: 'INFO started\nERROR timeout while contacting db',
  },
];

function rules(): ExtractionRule[] {
  return [
    createRule({
      id: 'error',
      label: '错误',
      type: 'keyword',
      pattern: 'ERROR',
      priority: 10,
      createdAt: 1,
    }),
    createRule({
      id: 'warn',
      label: '警告',
      type: 'keyword',
      pattern: 'WARN',
      priority: 5,
      createdAt: 2,
    }),
    createRule({
      id: 'regexErr',
      label: '错误短语',
      type: 'regex',
      pattern: 'ERROR \\w+',
      flags: '',
      priority: 1,
      createdAt: 3,
    }),
  ];
}

test('line index resolves offset to line and column', () => {
  const index = new LineIndex(docs[0].text);
  const position = index.positionAt(docs[0].text.indexOf('WARN'));
  assert.deepEqual(position, {
    offset: docs[0].text.indexOf('WARN'),
    line: 1,
    column: 0,
  });
  assert.match(index.evidence(0, 5), /ERROR/);
});

test('same rule set produces the same deterministic hit count and order', async () => {
  const first = await runExtraction(docs, rules(), new AbortController().signal);
  const second = await runExtraction(
    docs,
    [...rules()].reverse(),
    new AbortController().signal,
  );
  assert.equal(first.cancelled, false);
  assert.equal(first.hits.length, second.hits.length);
  assert.deepEqual(
    first.hits.map((hit) => hit.id),
    second.hits.map((hit) => hit.id),
  );
  assert.deepEqual(
    first.appliedRuleIds,
    second.appliedRuleIds,
  );
  // ERROR x3 (doc1 x2, doc2 x1), WARN x1, regex ERROR-word x3
  assert.equal(first.hits.length, 7);
});

test('repeated runs produce identical hits including conflict annotations', async () => {
  const baseline = await runExtraction(docs, rules(), new AbortController().signal);
  for (let attempt = 0; attempt < 5; attempt++) {
    const next = await runExtraction(docs, rules(), new AbortController().signal);
    assert.equal(next.hits.length, baseline.hits.length);
    assert.deepEqual(
      next.hits.map((hit) => [hit.id, hit.conflictGroup, hit.decision]),
      baseline.hits.map((hit) => [hit.id, hit.conflictGroup, hit.decision]),
    );
  }
});

test('overlapping keyword and regex hits are grouped as conflicts', async () => {
  const result = await runExtraction(docs, rules(), new AbortController().signal);
  const groups = buildConflictGroups(result.hits);
  assert.ok(groups.length >= 3);
  const pending = result.hits.filter((hit) => hit.decision === 'pending');
  const confirmed = result.hits.filter((hit) => hit.decision === 'confirmed');
  assert.ok(pending.length > 0);
  assert.ok(confirmed.length > 0);
  for (const group of groups) {
    const groupConfirmed = group.hits.filter((hit) => hit.decision === 'confirmed');
    const groupPending = group.hits.filter((hit) => hit.decision === 'pending');
    assert.equal(groupConfirmed.length, 1);
    assert.equal(groupPending.length, group.hits.length - 1);
    assert.equal(groupConfirmed[0].priority, Math.max(...group.hits.map((hit) => hit.priority)));
  }
  for (const hit of result.hits) {
    if (!hit.conflictGroup) {
      assert.equal(hit.decision, 'confirmed');
    }
  }
});

test('cancellation aborts the run and reports cancelled state', async () => {
  const manyDocs = Array.from({ length: 200 }, (_, index) => ({
    id: `d${index}`,
    name: `f${index}.txt`,
    text: 'ERROR '.repeat(500),
  }));
  const controller = new AbortController();
  const progress: number[] = [];
  const promise = runExtraction(manyDocs, rules(), controller.signal, {
    chunkSize: 5,
    onProgress: (event) => progress.push(event.processedDocs),
  });
  controller.abort();
  const result = await promise;
  assert.equal(result.cancelled, true);
  assert.ok(progress.length >= 1);
});

test('corpus dispose releases loaded text and resets stats', () => {
  const store = new CorpusStore();
  store.add(docs);
  assert.equal(store.size, 2);
  assert.ok(store.chars > 0);
  store.dispose();
  assert.equal(store.size, 0);
  assert.equal(store.chars, 0);
  assert.deepEqual([...store.getDocs()], []);
});

test('sortHits orders by document, offset and rule order', () => {
  const result = [
    makeHit('b', 1, 2, 0),
    makeHit('a', 10, 12, 2),
    makeHit('a', 5, 8, 1),
    makeHit('a', 5, 8, 0),
  ];
  sortHits(result);
  assert.deepEqual(
    result.map((hit) => [hit.docId, hit.start.offset, hit.ruleOrder]),
    [
      ['a', 5, 0],
      ['a', 5, 1],
      ['a', 10, 2],
      ['b', 1, 0],
    ],
  );
});

test('exports include position and evidence for every hit', async () => {
  const result = await runExtraction(docs, rules(), new AbortController().signal);
  const csv = hitsToCsv(result.hits);
  const json = hitsToJson(result.hits);
  assert.match(csv, /label,docName/);
  const parsed = JSON.parse(json) as Array<Record<string, unknown>>;
  assert.equal(parsed.length, result.hits.length);
  assert.ok(parsed.every((row) => typeof row.evidence === 'string'));
});

function makeHit(
  docId: string,
  start: number,
  end: number,
  ruleOrder: number,
) {
  return {
    id: `${docId}-${start}`,
    ruleId: 'r',
    label: 'L',
    docId,
    docName: `${docId}.txt`,
    start: { offset: start, line: 0, column: start },
    end: { offset: end, line: 0, column: end },
    match: 'x',
    evidence: 'x',
    priority: 0,
    ruleOrder,
    conflictGroup: null,
    decision: 'pending' as const,
  };
}
