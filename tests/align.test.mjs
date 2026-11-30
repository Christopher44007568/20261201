import { test } from 'node:test';
import assert from 'node:assert/strict';
import { align, statsOf, flatten } from '../dist/align.js';
import { normalizeText } from '../dist/normalize.js';
import { transcriptA, transcriptB } from '../dist/sample-data.js';

const rows = align(transcriptA, transcriptB);
const byKind = (k) => rows.filter((r) => r.kind === k);

test('归一化：标点/空白/全半角差异视为格式差异', () => {
  assert.equal(normalizeText('请您回忆一下，一九七三年冬天的情况！'),
    normalizeText('请您回忆一下一九七三年冬天的情况。'));
  assert.notEqual(normalizeText('冬天主要修理水泵和拖拉机。'),
    normalizeText('冬天主要是修理水泵和拖拉机。'));
});

test('对齐：纯格式差异与内容差异分开统计', () => {
  const s = statsOf(rows);
  assert.equal(s.formatOnly, 1); // p1s1 仅标点差异
  assert.equal(s.content, 2); // p2s2 多“是” + 不可识别被解析
  assert.ok(s.identical >= 6);
});

test('对齐：移动段落不误判为删除+新增', () => {
  const moves = byKind('move');
  assert.equal(moves.length, 1);
  assert.equal(moves[0].a[0].text, '那段路现在修成公路了。');
  const allDel = byKind('delete').flatMap((r) => r.a.map((u) => u.text));
  const allIns = byKind('insert').flatMap((r) => r.b.map((u) => u.text));
  assert.ok(!allDel.includes('那段路现在修成公路了。'));
  assert.ok(!allIns.includes('那段路现在修成公路了。'));
});

test('对齐：删除与新增各自独立成行', () => {
  const dels = byKind('delete');
  const inss = byKind('insert');
  assert.equal(dels.length, 1);
  assert.equal(dels[0].a[0].text, '到村里已经是后半夜了。');
  assert.equal(inss.length, 1);
  assert.equal(inss[0].b[0].text, '可惜老周前年已经过世了。');
});

test('对齐：属性差异标记（说话人/页码/不可识别/分段）', () => {
  const withAttr = (f) => rows.filter((r) => r.attrs.includes(f));
  assert.equal(withAttr('speaker-diff').length, 1); // 访谈员 vs 采访者
  assert.ok(withAttr('page-diff').length >= 1); // p5 页码 2 vs 3
  assert.equal(withAttr('unintelligible-diff').length, 1); // [无法辨认] 被解析
  assert.ok(withAttr('segmentation-diff').length >= 1); // p2 拆分
});

test('对齐：不可识别标记与解析文本配对为内容差异', () => {
  const pair = byKind('content').find(
    (r) => r.a[0].unintelligible || r.b[0].unintelligible,
  );
  assert.ok(pair, '应存在不可识别配对行');
  assert.equal(pair.a[0].text, '[无法辨认]');
  assert.equal(pair.b[0].text, '好像还有一位姓赵的。');
});

test('拍平：单元携带段落/说话人/页码上下文', () => {
  const units = flatten(transcriptA);
  assert.equal(units.length, 12);
  const p2s3 = units.find((u) => u.paraId === 'p2' && u.text.includes('大雪'));
  assert.equal(p2s3.speaker, '受访者');
  assert.equal(p2s3.page, 1);
  assert.equal(p2s3.paraEnd, true);
});
