import { describe, expect, it } from 'vitest';
import { csvRowsToObjects, parseCsv, parseNdjson, pickField } from './parsers';

describe('parseCsv', () => {
  it('处理引号、转义引号与字段内逗号', () => {
    const rows = parseCsv('a,b\n"x,y",z\n"q""q",v');
    expect(rows).toEqual([
      ['a', 'b'],
      ['x,y', 'z'],
      ['q"q', 'v'],
    ]);
  });

  it('跳过空行', () => {
    const rows = parseCsv('a,b\n1,2\n\n  \n3,4');
    expect(rows).toHaveLength(3);
  });
});

describe('csvRowsToObjects + pickField', () => {
  it('表头映射并支持别名/下划线不敏感', () => {
    const objs = csvRowsToObjects(parseCsv('Event_ID,Device_Profile,Time Stamp\nE1,P1,2026-01-01T00:00:00'));
    const first = objs[0];
    if (!first) throw new Error('应解析出一行数据');
    expect(first['Event_ID']).toBe('E1');
    expect(pickField(first, ['eventId'])).toBe('E1');
    expect(pickField(first, ['device_profile'])).toBe('P1');
    expect(pickField(first, ['timestamp'])).toBe('2026-01-01T00:00:00');
  });
});

describe('parseNdjson', () => {
  it('逐行解析并字符串化非字符串值', () => {
    const out = parseNdjson('{"a":1,"b":"x"}\n\n{"a":2}');
    expect(out).toEqual([
      { a: '1', b: 'x' },
      { a: '2' },
    ]);
  });

  it('非法 JSON 报带行号的错误', () => {
    expect(() => parseNdjson('{"a":1}\n{bad}')).toThrow(/第 2 行/);
  });
});
