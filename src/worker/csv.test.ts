import { describe, expect, it } from 'vitest';
import { CsvStreamParser, mapHeaders, sniffDelimiter } from './csv';

describe('CsvStreamParser', () => {
  it('parses quoted fields and records split across chunks', () => {
    const rows: string[][] = [];
    const parser = new CsvStreamParser((fields) => rows.push(fields));
    parser.setDelimiter(',');
    parser.push('station,device,timestamp,parameter,value\r\n');
    parser.push('"ST-01","device ""A""",2026-01-01T0');
    parser.push('0:00:00Z,temperature,21.5\r\n');
    parser.finish();
    expect(rows).toEqual([
      ['station', 'device', 'timestamp', 'parameter', 'value'],
      ['ST-01', 'device "A"', '2026-01-01T00:00:00Z', 'temperature', '21.5'],
    ]);
  });

  it('detects delimiters outside quotes and maps aliases', () => {
    expect(sniffDelimiter('site_id;sensor;datetime;metric;reading')).toBe(';');
    expect(
      mapHeaders(['site_id', 'sensor_id', 'datetime', 'metric', 'reading', 'units']),
    ).toEqual({
      station: 0,
      device: 1,
      timestamp: 2,
      parameter: 3,
      value: 4,
      unit: 5,
      timezone: -1,
    });
  });
});
