import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runExtraction } from '../src/core/engine.ts';
import { CorpusIndex } from '../src/core/textIndex.ts';
import { createRule } from '../src/core/rules.ts';
import type { CorpusDocument } from '../src/types.ts';

test('cancelled and finished runs both release the corpus line index', async () => {
  const docs: CorpusDocument[] = Array.from({ length: 40 }, (_, index) => ({
    id: `doc_${index}`,
    name: `f${index}.txt`,
    text: 'ERROR boom\nWARN bang\n'.repeat(200),
  }));
  const rule = createRule({ type: 'keyword', pattern: 'ERROR', priority: 1 });

  const clears: string[] = [];
  const originalClear = CorpusIndex.prototype.clear;
  CorpusIndex.prototype.clear = function patchedClear(): void {
    clears.push('cleared');
    return originalClear.call(this);
  };

  try {
    const controller = new AbortController();
    const pending = runExtraction(docs, [rule], controller.signal, { chunkSize: 2 });
    controller.abort();
    const cancelled = await pending;
    assert.equal(cancelled.cancelled, true);
    assert.ok(clears.length >= 1, 'cancel path must drop retained indexes');

    const finished = await runExtraction(docs, [rule], new AbortController().signal);
    assert.equal(finished.cancelled, false);
    assert.ok(finished.hits.length > 0);
    assert.ok(clears.length >= 2, 'finish path must drop retained indexes');
  } finally {
    CorpusIndex.prototype.clear = originalClear;
  }
});
