import type { StreamEvent } from './types';

/**
 * 分块 NDJSON 解析器。
 * 维护跨 chunk 的半行缓冲，逐行产出事件；不缓存全量数据，
 * 500 万行场景下内存只与“最长单行 + 当前 chunk”相关。
 */
export class NdjsonParser {
  private buffer = '';

  /**
   * 喂入一段 UTF-8 文本。返回本段内完整行对应的事件与坏行序号（相对全行号）。
   * 调用方负责维护行号游标；坏行也占一行。
   */
  push(chunk: string): { events: ParsedLine[] } {
    this.buffer += chunk;
    const events: ParsedLine[] = [];

    let newlineIndex = this.buffer.indexOf('\n');
    while (newlineIndex !== -1) {
      const rawLine = this.buffer.slice(0, newlineIndex);
      this.buffer = this.buffer.slice(newlineIndex + 1);
      events.push(parseLine(rawLine));
      newlineIndex = this.buffer.indexOf('\n');
    }
    return { events };
  }

  /** 文件结束时冲刷最后一行（无换行结尾的情况） */
  flush(): ParsedLine[] {
    if (this.buffer.length === 0) return [];
    const tail = parseLine(this.buffer);
    this.buffer = '';
    return [tail];
  }

}

export interface ParsedLine {
  event: StreamEvent | null;
  /** 解析失败（非 JSON、缺少合法 seq） */
  malformed: boolean;
  /** 该行 UTF-8 字节长度（含行尾，用于断点字节偏移） */
  byteSize: number;
}

function parseLine(rawLine: string): ParsedLine {
  const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
  const byteSize = byteLength(line) + 1;
  if (line.trim().length === 0) {
    return { event: null, malformed: true, byteSize };
  }
  try {
    const parsed = JSON.parse(line) as Partial<StreamEvent>;
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      !Number.isSafeInteger(parsed.seq) ||
      (parsed.seq as number) < 1
    ) {
      return { event: null, malformed: true, byteSize };
    }
    return {
      event: {
        seq: parsed.seq as number,
        type: typeof parsed.type === 'string' ? parsed.type : 'event',
        payload: parsed.payload,
      },
      malformed: false,
      byteSize,
    };
  } catch {
    return { event: null, malformed: true, byteSize };
  }
}

/** 与 TextDecoder/Blob 一致的 UTF-8 字节长度，保证断点字节偏移可回退 */
export function byteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  return Buffer.byteLength(text, 'utf8');
}
