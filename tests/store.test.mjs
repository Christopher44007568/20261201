import { test } from 'node:test';
import assert from 'node:assert/strict';
import { align } from '../dist/align.js';
import { MergeStore } from '../dist/store.js';
import { transcriptA, transcriptB } from '../dist/sample-data.js';

const rows = align(transcriptA, transcriptB);
const someRow = rows.find((r) => r.kind === 'content');

test('撤销：逐步回退决定与理由', () => {
  const store = new MergeStore(rows);
  store.setChoice(someRow.id, 'B');
  store.setRationale(someRow.id, '复听版更可靠');
  assert.equal(store.decisions.get(someRow.id).rationale, '复听版更可靠');
  store.undo();
  assert.equal(store.decisions.get(someRow.id).rationale, '');
  store.undo();
  assert.equal(store.decisions.has(someRow.id), false);
});

test('取消合并：恢复到最后保存的选择状态', () => {
  const store = new MergeStore(rows);
  store.setChoice(someRow.id, 'B');
  store.setRationale(someRow.id, '采用复听结果');
  store.save();
  assert.equal(store.dirty, false);
  store.setChoice(someRow.id, 'A');
  store.setChoice(rows.find((r) => r.kind === 'insert').id, 'none');
  assert.equal(store.dirty, true);
  store.cancelMerge();
  assert.equal(store.dirty, false);
  assert.equal(store.decisions.get(someRow.id).choice, 'B');
  assert.equal(store.decisions.get(someRow.id).rationale, '采用复听结果');
  assert.equal(store.decisions.size, 1);
});

test('取消合并：清空撤销栈，原始版本对象不被修改', () => {
  const aBefore = JSON.stringify(transcriptA);
  const bBefore = JSON.stringify(transcriptB);
  const store = new MergeStore(rows);
  store.setChoice(someRow.id, 'B');
  store.cancelMerge();
  assert.equal(store.canUndo, false);
  assert.equal(JSON.stringify(transcriptA), aBefore);
  assert.equal(JSON.stringify(transcriptB), bBefore);
});
