import { describe, expect, it } from 'vitest';
import { parseCsv, toCsv } from './csv';
import { buildKeyCounts, evaluateKey, estimateJoin, profileTable } from './keyStats';
import { buildEvaluationCsv } from './exportEval';
import type { CandidateKey, CsvTable } from './types';

function table(fileName: string, headers: string[], rows: string[][]): CsvTable {
  return { fileName, headers, rows };
}

describe('parseCsv', () => {
  it('解析引号、逗号与换行', () => {
    const rows = parseCsv('a,b\n"x,y","he said ""hi"""\n1,2\n');
    expect(rows).toEqual([
      ['a', 'b'],
      ['x,y', 'he said "hi"'],
      ['1', '2'],
    ]);
  });

  it('处理 CRLF 与空行', () => {
    const rows = parseCsv('a,b\r\n1,2\r\n\r\n3,4');
    expect(rows).toEqual([
      ['a', 'b'],
      ['1', '2'],
      ['3', '4'],
    ]);
  });

  it('toCsv 转义特殊字符', () => {
    expect(toCsv([['a,b', 'c"d']])).toBe('"a,b","c""d"');
  });
});

describe('空值处理', () => {
  const t = table('a.csv', ['id', 'name'], [
    ['1', 'x'],
    ['', 'y'],
    ['  ', 'z'],
    ['2', 'w'],
  ]);

  it('空字符串与纯空白视为空键，不参与匹配', () => {
    const { counts, nullKeyRows } = buildKeyCounts(t, ['id']);
    expect(nullKeyRows).toBe(2);
    expect(counts.size).toBe(2);
  });

  it('唯一率按有效行计算', () => {
    const p = profileTable(t, ['id']);
    expect(p.uniquenessRate).toBe(1);
    expect(p.nullKeyRows).toBe(2);
  });

  it('缺失列视为空键', () => {
    const { nullKeyRows } = buildKeyCounts(t, ['missing']);
    expect(nullKeyRows).toBe(4);
  });
});

describe('复合键与重复组合', () => {
  const t = table('b.csv', ['a', 'b'], [
    ['1', 'x'],
    ['1', 'x'],
    ['1', 'y'],
    ['2', 'x'],
  ]);

  it('复合键统计重复组合', () => {
    const p = profileTable(t, ['a', 'b']);
    expect(p.distinctKeys).toBe(3);
    expect(p.duplicateGroups).toBe(1);
    expect(p.duplicateKeyRows).toBe(2);
    expect(p.uniquenessRate).toBeCloseTo(0.5);
    expect(p.maxMultiplicity).toBe(2);
  });

  it('单列键与复合键结果不同', () => {
    const single = profileTable(t, ['a']);
    expect(single.distinctKeys).toBe(2);
    expect(single.duplicateGroups).toBe(1);
  });
});

describe('连接估计：一对多与多对多', () => {
  const left = table('L.csv', ['id'], [['1'], ['2'], ['2'], ['3']]);
  const right = table('R.csv', ['id'], [['2'], ['2'], ['3'], ['4']]);
  const key: CandidateKey = { id: 'k1', name: 'id', leftColumns: ['id'], rightColumns: ['id'] };

  it('孤儿记录按行统计', () => {
    const j = estimateJoin(left, right, key);
    expect(j.leftOrphanRows).toBe(1);
    expect(j.rightOrphanRows).toBe(1);
    expect(j.leftOnlyKeys).toBe(1);
    expect(j.rightOnlyKeys).toBe(1);
  });

  it('连接行数与放大倍数', () => {
    const j = estimateJoin(left, right, key);
    expect(j.matchedKeys).toBe(2);
    expect(j.estimatedJoinRows).toBe(2 * 2 + 1 * 1);
    expect(j.amplificationVsLeft).toBeCloseTo(5 / 4);
    expect(j.amplificationVsRight).toBeCloseTo(5 / 4);
  });

  it('识别多对多键与最大扇出', () => {
    const j = estimateJoin(left, right, key);
    expect(j.manyToManyKeys).toBe(1);
    expect(j.maxPairFanout).toBe(4);
  });

  it('空键不参与孤儿或匹配统计', () => {
    const l2 = table('L.csv', ['id'], [['1'], ['']]);
    const r2 = table('R.csv', ['id'], [['']]);
    const j = estimateJoin(l2, r2, key);
    expect(j.matchedKeys).toBe(0);
    expect(j.leftOrphanRows).toBe(1);
    expect(j.rightOrphanRows).toBe(0);
  });
});

describe('导出评估表', () => {
  it('保留原文件名与候选键来源', () => {
    const left = table('orders.csv', ['oid', 'cid'], [['1', 'c1']]);
    const right = table('customers.csv', ['cid'], [['c1']]);
    const key: CandidateKey = {
      id: 'k1',
      name: '客户键',
      leftColumns: ['cid'],
      rightColumns: ['cid'],
    };
    const ev = evaluateKey(left, right, key);
    const csv = buildEvaluationCsv([ev], left, right, new Date('2026-12-01T00:00:00Z'));
    expect(csv).toContain('orders.csv');
    expect(csv).toContain('customers.csv');
    expect(csv).toContain('客户键');
    expect(csv).toContain('候选键来源-左表列');
    expect(csv.charCodeAt(0)).toBe(0xfeff);
  });
});
