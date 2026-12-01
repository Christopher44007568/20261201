import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCsv, parseCsvTable } from '../src/lib/csv.ts';
import {
  alignRounds,
  detectDuplicates,
  diffRounds,
  effectiveRows,
  isRoundBlocked,
  noteKey,
} from '../src/lib/align.ts';
import { defaultSettings } from '../src/lib/storage.ts';
import type { RawRow, Round } from '../src/lib/types.ts';

function row(rowIndex: number, values: Record<string, string>): RawRow {
  return { rowIndex, values };
}

function makeRound(id: string, rows: RawRow[], headers: string[]): Round {
  return {
    id,
    name: id,
    fileLabel: `${id}.csv`,
    importedAt: 0,
    headers,
    rows,
    idColumn: '设施编号',
    itemColumn: '检查项',
    duplicateGroups: detectDuplicates(rows, '设施编号', '检查项'),
    resolutions: {},
  };
}

test('parseCsv 支持引号、转义与字段内换行', () => {
  const grid = parseCsv('a,b\n"x,y","he said ""ok"""\n"line1\nline2",z\n');
  assert.deepEqual(grid, [
    ['a', 'b'],
    ['x,y', 'he said "ok"'],
    ['line1\nline2', 'z'],
  ]);
});

test('同一复合键在一轮中重复出现时检测为重复组并阻断自动对齐', () => {
  const round = makeRound(
    'r1',
    [
      row(1, { 设施编号: 'A1', 检查项: '井盖', 状态: '正常' }),
      row(2, { 设施编号: 'A1', 检查项: '井盖', 状态: '破损' }),
      row(3, { 设施编号: 'A1', 检查项: '路灯', 状态: '正常' }),
    ],
    ['设施编号', '检查项', '状态'],
  );
  assert.equal(round.duplicateGroups.length, 1);
  assert.deepEqual(round.duplicateGroups[0].keyParts, ['A1', '井盖']);
  assert.equal(isRoundBlocked(round), true);

  const result = alignRounds([round], defaultSettings);
  assert.deepEqual(result.blockedRoundIds, ['r1']);
  assert.equal(result.records.length, 0);

  round.resolutions[round.duplicateGroups[0].key] = 2;
  assert.equal(isRoundBlocked(round), false);
  const kept = effectiveRows(round);
  assert.deepEqual(kept.map((item) => item.rowIndex), [2, 3]);

  const aligned = alignRounds([round], defaultSettings);
  assert.deepEqual(aligned.blockedRoundIds, []);
  assert.equal(aligned.records.length, 2);
});

test('相邻轮次识别新增、消失、字段变化与不变', () => {
  const r1 = makeRound(
    'r1',
    [
      row(1, { 设施编号: 'A1', 检查项: '井盖', 状态: '正常', 位置: '路口' }),
      row(2, { 设施编号: 'A2', 检查项: '路灯', 状态: '正常', 位置: '桥东' }),
    ],
    ['设施编号', '检查项', '状态', '位置'],
  );
  const r2 = makeRound(
    'r2',
    [
      row(1, { 设施编号: 'A1', 检查项: '井盖', 状态: '破损', 位置: '路口' }),
      row(2, { 设施编号: 'A3', 检查项: '护栏', 状态: '正常', 位置: '桥西' }),
    ],
    ['设施编号', '检查项', '状态', '位置'],
  );
  const diffs = diffRounds(r1, r2, defaultSettings);
  const byKey = Object.fromEntries(diffs.map((diff) => [diff.key, diff]));
  assert.equal(byKey[JSON.stringify(['A1', '井盖'])].kind, 'changed');
  assert.equal(byKey[JSON.stringify(['A2', '路灯'])].kind, 'removed');
  assert.equal(byKey[JSON.stringify(['A3', '护栏'])].kind, 'added');

  const aligned = alignRounds([r1, r2], defaultSettings);
  assert.equal(aligned.records.length, 3);
  const a1 = aligned.records.find((record) => record.facilityId === 'A1')!;
  assert.equal(a1.byRound.r1!.values['状态'], '正常');
  assert.equal(a1.byRound.r2!.values['状态'], '破损');
});

test('不可变字段变化与终态回退判定为矛盾', () => {
  const settings = {
    immutableFields: ['位置'],
    statusColumn: '状态',
    terminalStatuses: ['已报废'],
    revertedStatuses: ['正常'],
  };
  const r1 = makeRound(
    'r1',
    [row(1, { 设施编号: 'A1', 检查项: '井盖', 状态: '已报废', 位置: '路口', 备注: 'x' })],
    ['设施编号', '检查项', '状态', '位置', '备注'],
  );
  const r2 = makeRound(
    'r2',
    [row(1, { 设施编号: 'A1', 检查项: '井盖', 状态: '正常', 位置: '桥头', 备注: 'y' })],
    ['设施编号', '检查项', '状态', '位置', '备注'],
  );
  const [diff] = diffRounds(r1, r2, settings);
  assert.equal(diff.hasContradiction, true);
  const byField = Object.fromEntries(diff.fields.map((change) => [change.field, change]));
  assert.equal(byField['位置'].contradiction, true);
  assert.equal(byField['状态'].contradiction, true);
  assert.equal(byField['备注'].contradiction, false);
});

test('无检查项列时退化为仅按设施编号对齐', () => {
  const r1: Round = {
    ...makeRound('r1', [row(1, { 设施编号: 'A1', 状态: '正常' })], ['设施编号', '状态']),
    itemColumn: null,
    duplicateGroups: detectDuplicates([row(1, { 设施编号: 'A1', 状态: '正常' })], '设施编号', null),
  };
  const r2: Round = {
    ...makeRound('r2', [row(1, { 设施编号: 'A1', 状态: '维修' })], ['设施编号', '状态']),
    itemColumn: null,
    duplicateGroups: detectDuplicates([row(1, { 设施编号: 'A1', 状态: '维修' })], '设施编号', null),
  };
  const [diff] = diffRounds(r1, r2, defaultSettings);
  assert.equal(diff.key, JSON.stringify(['A1']));
  assert.equal(diff.kind, 'changed');
});

test('parseCsvTable 处理重名列与空文件', () => {
  const empty = parseCsvTable('');
  assert.deepEqual(empty.headers, []);
  const table = parseCsvTable('编号,备注,备注\nA1,x,y\n');
  assert.deepEqual(table.headers, ['编号', '备注', '备注_2']);
  assert.equal(table.rows[0].values['备注_2'], 'y');
});

test('noteKey 由轮次对、记录键与字段稳定组成', () => {
  assert.equal(noteKey('r1->r2', '["A1"]', '状态'), 'r1->r2||["A1"]||状态');
});
