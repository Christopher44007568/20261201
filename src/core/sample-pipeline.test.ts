import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseBusinessTable, parseDivisionTable, parseEventTable } from './importer';
import { buildEdges, deriveEvents } from './event-deriver';
import { mapBusinessRecords } from './mapping';
import { exportMappedCsv } from './exporter';
import { parseCsv } from './csv';

const sampleDir = join(process.cwd(), 'public', 'sample');

describe('示例数据端到端流水线', () => {
  const history = parseDivisionTable(readFileSync(join(sampleDir, 'history.csv'), 'utf8'), 0).records;
  const current = parseDivisionTable(readFileSync(join(sampleDir, 'current.csv'), 'utf8'), 2024).records;
  const explicitEvents = parseEventTable(readFileSync(join(sampleDir, 'events.csv'), 'utf8')).events;
  const business = parseBusinessTable(readFileSync(join(sampleDir, 'business.csv'), 'utf8'));

  const edges = buildEdges([...deriveEvents(history, current), ...explicitEvents]);
  const results = mapBusinessRecords(business.records, {
    current,
    edges,
    decisions: new Map(),
  });
  const resultByRow = new Map(results.map((result) => [result.rowIndex, result]));
  const byId = new Map(
    business.records.map((record) => [record.raw['业务ID'], resultByRow.get(record.rowIndex)!]),
  );

  it('武隆两次变更（512326→500232→500156）完整归一', () => {
    expect(byId.get('BIZ001')!.finalCode).toBe('500156');
    expect(byId.get('BIZ002')!.finalCode).toBe('500156');
  });

  it('黄岩拆分产生歧义，两个朝阳一个唯一、一个歧义', () => {
    expect(byId.get('BIZ003')!.status).toBe('ambiguous');
    expect(byId.get('BIZ008')!.status).toBe('mapped');
    expect(byId.get('BIZ008')!.finalCode).toBe('110105');
    expect(byId.get('BIZ009')!.status).toBe('ambiguous');
  });

  it('巢湖事件表与庐江上下级变化均自动归一', () => {
    expect(byId.get('BIZ004')!.finalCode).toBe('340181');
    expect(byId.get('BIZ005')!.finalCode).toBe('340124');
  });

  it('呼兰撤县设区由快照自动推导，现行代码直接命中', () => {
    expect(byId.get('BIZ006')!.finalCode).toBe('230111');
    expect(byId.get('BIZ007')!.status).toBe('current');
  });

  it('未知代码无法判定', () => {
    expect(byId.get('BIZ010')!.status).toBe('unresolved');
  });

  it('导出 CSV 每行都有原代码与最终映射列，原始业务列无损', () => {
    const csv = exportMappedCsv(business.records, results, business.headers);
    const table = parseCsv(csv);
    expect(table.rows).toHaveLength(business.records.length);
    expect(table.headers).toContain('归一_原代码');
    expect(table.headers).toContain('归一_最终代码');
    expect(table.headers).toContain('金额');
    for (const row of table.rows) {
      expect(row['归一_原代码']).not.toBe('');
    }
    const unresolvedRow = table.rows.find((row) => row['业务ID'] === 'BIZ010')!;
    expect(unresolvedRow['归一_最终代码']).toBe('');
    expect(unresolvedRow['归一_状态']).toBe('无法判定');
  });
});
