import { describe, expect, it } from 'vitest';
import { parseCsv, toCsv } from '../src/engine/csv';

describe('parseCsv', () => {
  it('parses headers, rows, blank cells and BOM', () => {
    const table = parseCsv('\uFEFFname,city\r\nAlice,Shanghai\r\nBob,\r\n');
    expect(table.columns).toEqual(['name', 'city']);
    expect(table.rows).toEqual([
      { name: 'Alice', city: 'Shanghai' },
      { name: 'Bob', city: '' },
    ]);
  });

  it('handles quoted fields, escaped quotes and embedded newlines', () => {
    const table = parseCsv('a,b\r\n"hello, world","say ""hi"""\r\n"line1\nline2",x\r\n');
    expect(table.rows[0]).toEqual({ a: 'hello, world', b: 'say "hi"' });
    expect(table.rows[1]).toEqual({ a: 'line1\nline2', b: 'x' });
  });

  it('round-trips through the serializer deterministically', () => {
    const source = 'name,note\r\nAlice,"a, b"\r\nBob,"line1\nline2"\r\n';
    const table = parseCsv(source);
    expect(toCsv(table)).toBe(source);
    expect(toCsv(parseCsv(toCsv(table)))).toBe(source);
  });

  it('returns an empty table for empty input', () => {
    expect(parseCsv('')).toEqual({ columns: [], rows: [] });
  });
});
