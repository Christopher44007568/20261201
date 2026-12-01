/**
 * 事件流修复控制台核心类型定义。
 * 所有核心逻辑只依赖纯 TS 数据结构，不触碰 DOM / Worker / 网络，
 * 以便在 Node（vitest）与浏览器 Web Worker 中复用同一套实现。
 */

/** 输入 NDJSON 中每一行解析出的事件 */
export interface StreamEvent {
  /** 事件序号，单调递增为正常流 */
  seq: number;
  /** 业务事件类型，仅用于展示与回放 */
  type: string;
  /** 原始负载（保留原始字段，修复时会补充 marker） */
  payload?: unknown;
}

export type AnomalyKind = 'gap' | 'duplicate' | 'out_of_order';

/** 检测到的异常记录（列表只保留前 N 条用于展示，计数始终全量） */
export interface AnomalyRecord {
  kind: AnomalyKind;
  /** 触发异常的事件序号 */
  seq: number;
  /** 触发时的行号（1 起） */
  line: number;
  /** 上一条已接受事件的序号（gap / out_of_order 时有意义） */
  prevSeq: number;
  /** 缺失序号数量（仅 gap） */
  missing: number;
}

export type RepairKind = 'truncate' | 'placeholder' | 'reorder';

/** 修复记录（修复日志条目，持久化到 IndexedDB） */
export interface RepairRecord {
  id: string;
  kind: RepairKind;
  atLine: number;
  /** truncate: 截取到的行号；placeholder: 补入的序号；reorder: 重排区间 */
  target: number;
  /** reorder 时的重排区间终点（含） */
  endSeq?: number;
  note: string;
  timestamp: number;
}

/** 序号位图（分页，稀疏友好），替代全量 Set 以控制 500 万级内存 */
export interface SeenPages {
  /** key: 序号所在页（seq >> 12），value: 该页 4096 位的位图 */
  pages: Record<number, Uint32Array>;
  seenCount: number;
}

/** 检测器完整状态 —— 可结构化克隆、可序列化、可断点恢复 */
export interface DetectorState {
  lastSeq: number;
  maxSeq: number;
  line: number;
  bytes: number;
  seen: SeenPages;
  counts: {
    total: number;
    accepted: number;
    gap: number;
    duplicate: number;
    outOfOrder: number;
    placeholders: number;
    malformed: number;
  };
  /** 展示用异常样本（最多 maxSamples 条/类） */
  samples: AnomalyRecord[];
  sampleOverflow: Record<AnomalyKind, boolean>;
}

export interface Checkpoint {
  id: string;
  label: string;
  createdAt: number;
  /** 创建时已处理的输入行数与字节偏移 */
  line: number;
  bytes: number;
  state: DetectorState;
  /** 创建该断点时已存在的修复记录数量（恢复时截断修复日志） */
  repairsApplied: number;
}

export interface ProgressInfo {
  /** 完整检测状态快照：取消/刷新后可直接从该状态恢复，无需重读 */
  state: DetectorState;
  /** 合成模式下的完成比例辅助字段 */
  totalLines?: number;
}

/** 每条输入行的处理结果，供 Worker 汇总 */
export interface IngestResult {
  anomaly: AnomalyRecord | null;
  malformed: boolean;
}

export const PAGE_BITS = 12;
export const PAGE_SIZE = 1 << PAGE_BITS; // 4096
export const PAGE_MASK = PAGE_SIZE - 1;
export const MAX_SAMPLES_PER_KIND = 250;
