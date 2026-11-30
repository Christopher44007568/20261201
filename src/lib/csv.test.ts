import { describe, expect, it } from 'vitest'
import { mapCsvToRecords, parseCsv, recordsToCsv } from './csv'

describe('CSV import', () => {
  it('parses quoted cells, embedded commas and escaped quotes', () => {
    const parsed = parseCsv(
      '机构名称,地址,别名\n"上海示例中心","上海市,徐汇区","示例 | ""简称"""\n',
    )
    expect(parsed.headers).toEqual(['机构名称', '地址', '别名'])
    expect(parsed.rows[0]).toEqual(['上海示例中心', '上海市,徐汇区', '示例 | "简称"'])
  })

  it('maps common Chinese headers and splits aliases', () => {
    const mapped = mapCsvToRecords(
      '名称,简称,住所,统一社会信用代码,来源\n上海示例中心,示例 | 示例中心,上海市徐汇区,CODE-1,来源甲\n',
      '示例.csv',
    )
    expect(mapped.records).toHaveLength(1)
    expect(mapped.records[0].aliases).toEqual(['示例', '示例中心'])
    expect(mapped.records[0].address).toBe('上海市徐汇区')
    expect(mapped.records[0].externalId).toBe('CODE-1')
    expect(mapped.records[0].source).toBe('来源甲')
  })

  it('exports stable, re-importable headers', () => {
    const mapped = mapCsvToRecords(
      '机构名称,别名,地址,外部编号,来源\n上海示例中心,示例中心,上海市徐汇区,CODE-1,来源甲\n',
      '示例.csv',
    )
    const exported = recordsToCsv(mapped.records)
    expect(exported).toContain('机构名称')
    expect(exported).toContain('合并来源')
    expect(parseCsv(exported).rows[0][0]).toBe('上海示例中心')
  })
})
