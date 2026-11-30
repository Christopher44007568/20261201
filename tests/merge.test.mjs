import { test } from 'node:test';
import assert from 'node:assert/strict';
import { align } from '../dist/align.js';
import { buildMerged, pageImpacts, checkCitations, effectiveChoice }
  from '../dist/merge.js';
import { MergeStore } from '../dist/store.js';
import { transcriptA, transcriptB, sampleCitations }
  from '../dist/sample-data.js';

const rows = align(transcriptA, transcriptB);
const rowOf = (text) =>
  rows.find(
    (r) =>
      r.a.some((u) => u.text === text) || r.b.some((u) => u.text === text),
  );

test('合并：默认决定下移动句采用 B 的位置（末尾）', () => {
  const merged = buildMerged(rows, new Map());
  const texts = merged.map((s) => s.text);
  assert.equal(texts[texts.length - 2], '那段路现在修成公路了。');
  assert.equal(texts[texts.length - 1], '可惜老周前年已经过世了。');
});

test('合并：移动句选择 A 时放回原位', () => {
  const store = new MergeStore(rows);
  const moveRow = rows.find((r) => r.kind === 'move');
  store.setChoice(moveRow.id, 'A');
  const texts = buildMerged(rows, store.decisions).map((s) => s.text);
  const idxRoad = texts.indexOf('那段路现在修成公路了。');
  const idxAsk = texts.indexOf('您还记得同行的都有谁吗？');
  assert.ok(idxRoad < idxAsk, '公路句应回到提问之前');
});

test('合并：新增可保留或放弃，删除可确认或保留', () => {
  const store = new MergeStore(rows);
  const insRow = rowOf('可惜老周前年已经过世了。');
  const delRow = rowOf('到村里已经是后半夜了。');
  store.setChoice(insRow.id, 'none');
  store.setChoice(delRow.id, 'A');
  const texts = buildMerged(rows, store.decisions).map((s) => s.text);
  assert.ok(!texts.includes('可惜老周前年已经过世了。'));
  assert.ok(texts.includes('到村里已经是后半夜了。'));
});

test('页码影响：局部改动只影响依赖页码', () => {
  const impacts = pageImpacts(rows, new Map(), transcriptA);
  const pages = impacts.map((p) => p.page);
  // 默认决定下只有第 2、3 页被触及，第 1 页不受影响
  assert.deepEqual(pages, [2, 3]);
  assert.ok(!pages.includes(1));
});

test('引用追踪：页码平移、替换与移除可被识别', () => {
  const reports = checkCitations(rows, new Map(), transcriptA, sampleCitations);
  const byId = Object.fromEntries(reports.map((r) => [r.citation.id, r]));
  assert.equal(byId.c1.status, 'unchanged');
  assert.equal(byId.c2.status, 'page-shifted'); // 公路句移到第 3 页
  assert.equal(byId.c2.mergedPage, 3);
  assert.equal(byId.c3.status, 'unchanged'); // 默认保留 A 的 [无法辨认]
  const store = new MergeStore(rows);
  // 采用 B 的复听文本 → 基线句子被替换
  store.setChoice(rows.find((r) => r.a[0]?.unintelligible).id, 'B');
  // 确认删除“到村里已经是后半夜了。” → 引用目标消失
  store.setChoice(rowOf('到村里已经是后半夜了。').id, 'none');
  const after = checkCitations(rows, store.decisions, transcriptA, sampleCitations);
  const byId2 = Object.fromEntries(after.map((r) => [r.citation.id, r]));
  assert.equal(byId2.c3.status, 'replaced');
  assert.equal(byId2.c4.status, 'removed');
});

test('决定：待定行有类型化回退选择', () => {
  const none = new Map();
  assert.deepEqual(effectiveChoice(rowOf('当时您在哪里工作？'), none),
    { choice: 'A', pending: true });
  assert.equal(effectiveChoice(rowOf('可惜老周前年已经过世了。'), none).choice, 'B');
  assert.equal(effectiveChoice(rowOf('到村里已经是后半夜了。'), none).choice, 'A');
});
