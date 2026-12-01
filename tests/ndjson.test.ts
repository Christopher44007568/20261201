import { describe, expect, it } from 'vitest';
import { NdjsonParser } from '../src/core/ndjson';

describe('NDJSON 分块解析器', () => {
  it('处理跨 chunk 的半行', () => {
    const parser = new NdjsonParser();
    const first = parser.push('{"seq":1,"type":"a"}\n{"seq":2,');
    expect(first.events).toHaveLength(1);
    expect(first.events[0].event?.seq).toBe(1);

    const second = parser.push('"type":"b"}\n');
    expect(second.events).toHaveLength(1);
    expect(second.events[0].event?.seq).toBe(2);
  });

  it('flush 处理无换行结尾的最后一行', () => {
    const parser = new NdjsonParser();
    parser.push('{"seq":1}\n{"seq":2}');
    const tail = parser.flush();
    expect(tail).toHaveLength(1);
    expect(tail[0].event?.seq).toBe(2);
  });

  it('标记坏行且仍占用行位', () => {
    const parser = new NdjsonParser();
    const { events } = parser.push(
      '{"seq":1}\nnot-json\n{"seq":"x"}\n\n',
    );
    expect(events.map((line) => line.malformed)).toEqual([
      false,
      true,
      true,
      true,
    ]);
  });

  it('每行携带 UTF-8 字节大小，支持断点字节统计', () => {
    const parser = new NdjsonParser();
    const { events } = parser.push('{"seq":1}\n{"seq":2}\n');
    expect(events[0].byteSize).toBeGreaterThan(0);
    expect(events[1].byteSize).toBe(events[0].byteSize);
  });
});
