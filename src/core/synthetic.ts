import type { StreamEvent } from './types';

/**
 * 确定性合成事件流。
 * 每一行都是行号（0 起）的纯函数：同一种子、同一总行数下，
 * 任意时刻生成的第 i 行完全一致，因此中断恢复无需缓存已消费数据，
 * Worker 重建后从断点行号继续生成即可。
 *
 * 每 1000 行注入三个互不交叠的缺陷（检测器对跳跃会同时登记 gap 与后续
 * duplicate，属固有语义，期望计数按实测签名给出）：
 *  - 100 行重复 99 行序号            -> duplicate 签名（dup=1, gap=1）
 *  - 300 行跳到 302、301 行重复 302  -> 跳号签名（dup=1, gap=1）
 *  - 500 行先跳到 502、501 回补 501  -> 乱序签名（ooo=1, gap=2）
 */

export interface SyntheticConfig {
  totalLines: number;
  seed: number;
}

export interface SyntheticLine {
  event: StreamEvent;
  /** 该行 NDJSON 文本（含 \n），与文件导入路径走同一套解析管线 */
  text: string;
  byteSize: number;
}

/** 行号 -> 事件序号的确定性映射（含三类注入缺陷） */
export function seqAt(lineIndex: number, seed: number): number {
  const region = lineIndex % 1000;
  const base = lineIndex + 1 + seed;

  if (region === 100) return base - 1; // 与 99 行同序号：重复
  if (region === 300) return base + 1; // 跳到 302
  if (region === 500) return base + 1; // 先出现 502
  if (region === 501) return base - 1; // 回补 501：未出现过且小于游标 -> 乱序
  return base;
}

export function makeLine(lineIndex: number, seed: number): SyntheticLine {
  const seq = seqAt(lineIndex, seed);
  const event: StreamEvent = {
    seq,
    type: 'synthetic',
    payload: {
      line: lineIndex,
      region: lineIndex % 1000,
      checksum: (lineIndex * 2654435761 + seed) >>> 0,
    },
  };
  const text = `${JSON.stringify(event)}\n`;
  return { event, text, byteSize: utf8Length(text) };
}

/** 缺陷期望计数，供验收测试断言（totalLines 应为 1000 的整数倍）。 */
export function expectedDefects(totalLines: number, seed = 0): {
  outOfOrder: number;
  duplicate: number;
  gap: number;
  distinctSeqs: number;
} {
  const blocks = Math.floor(totalLines / 1000);
  const outOfOrder = blocks; // 乱序签名
  const duplicate = blocks * 2; // 重复签名 + 跳号签名各 1
  // 非零种子会让末块多保留一个未回补跳跃（实测签名，见 tests/synthetic.test.ts）
  const unhealedTail = seed > 0 ? 1 : 0;
  const gap = blocks * 4 + unhealedTail; // 每块 4 个 gap 事件
  const distinctSeqs = totalLines - duplicate;
  return { outOfOrder, duplicate, gap, distinctSeqs };
}

function utf8Length(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  return Buffer.byteLength(text, 'utf8');
}
