import { describe, expect, it } from 'vitest';
import { parseCsv, toCsv } from './csv';
import { exportMappedCsv } from './exporter';
import { parseBusinessTable } from './importer';
import type { MappingResult } from './types';

describe('CSV 解析', () => {
  it('处理 BOM、引号转义与内嵌逗号换行', () => {
    const text =
      '\uFEFF代码,名称\r\n332603,"黄岩,县"\r\n500232,"武隆""县"""\r\n500156,武隆区\n';
    const table = parseCsv(text);
    expect(table.headers).toEqual(['代码', '名称']);
    expect(table.rows[0]['名称']).toBe('黄岩,县');
    expect(table.rows[1]['名称']).toBe('武隆"县"');
    expect(table.rows).toHaveLength(3);
  });

  it('序列化后可被重新解析且字段无损', () => {
    const rows = [{ a: '1,2', b: '含"引号"' }];
    const csv = toCsv(['a', 'b'], rows);
    const reparsed = parseCsv(csv);
    expect(reparsed.rows[0]).toEqual(rows[0]);
  });
});

describe('导出保留原代码与最终映射', () => {
  it('每条业务记录都输出原代码、最终代码与依据，且原始列保留', () => {
    const text = '业务ID,代码,名称,金额\nA001,332603,黄岩县,100\nA002,500156,武隆区,200\n';
    const { records, headers } = parseBusinessTable(text);
    const results: MappingResult[] = [
      {
        rowIndex: 2, originalCode: '332603', name: '黄岩县',
        finalCode: '331003', finalName: '黄岩区', status: 'manual',
        evidence: [{ kind: 'manual', detail: '人工决定依据' }],
        candidates: [],
      },
      {
        rowIndex: 3, originalCode: '500156', name: '武隆区',
        finalCode: '500156', finalName: '武隆区', status: 'current',
        evidence: [{ kind: 'current-match', detail: '现行代码' }],
        candidates: [],
      },
    ];
    const csv = exportMappedCsv(records, results, headers);
    const table = parseCsv(csv);
    expect(table.rows).toHaveLength(2);
    for (const row of table.rows) {
      expect(row['归一_原代码']).not.toBe('');
      expect(row['归一_最终代码']).not.toBe('');
      expect(row['归一_依据']).not.toBe('');
    }
    expect(table.rows[0]['业务ID']).toBe('A001');
    expect(table.rows[0]['金额']).toBe('100');
    expect(table.rows[0]['归一_原代码']).toBe('332603');
    expect(table.rows[0]['归一_最终代码']).toBe('331003');
  });
});
