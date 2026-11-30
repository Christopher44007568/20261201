/** 一条事件记录在标准化台中的完整状态。原值永不丢失、永不被原地改写。 */
export interface LogRecord {
  id: string;
  sourceId: string;
  sourceName: string;
  /** 源文件中的行号（CSV 不含表头，从 0 开始；NDJSON 为行号） */
  rowIndex: number;
  /** 原始字段，完整保留，用于追溯 */
  raw: Record<string, string>;
  eventId: string;
  deviceId: string;
  region: string;
  deviceProfile: string;
  /** 原始时间戳文本，逐字保留 */
  wallTimeRaw: string;
  inferredZone: string | null;
  inferenceSource: 'profile-fixed' | 'profile-zone' | 'region' | 'suffix' | 'none';
  inferenceNote: string;
  status: ResolveStatus;
  issue: string | null;
  /** 解析出的本地墙钟分量 */
  wall: WallParts | null;
  /** 状态为 resolved 时唯一的绝对时刻（epoch 毫秒，UTC） */
  absoluteMs: number | null;
  /** resolved 时采用的 UTC 偏移（分钟） */
  offsetMinutes: number | null;
  /** 歧义/缺口情况下所有候选时刻，resolved 时仅一个元素 */
  candidates: CandidateInstant[];
  /** 人工修正痕迹，按时间追加 */
  corrections: CorrectionEntry[];
}

export interface WallParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  second: number;
  millisecond: number;
}

export interface CandidateInstant {
  absoluteMs: number;
  offsetMinutes: number;
  /** fold 候选的次序说明 */
  label: string;
}

export interface CorrectionEntry {
  at: number;
  action: string;
  detail: string;
}

export type ResolveStatus = 'resolved' | 'ambiguous' | 'gap' | 'unresolved';

export interface ImportSource {
  id: string;
  name: string;
  format: 'csv' | 'ndjson';
  recordCount: number;
  importedAt: number;
}

export interface DataSourceConfig {
  /** 设备型号 -> 固定 UTC 偏移（分钟），不随夏令时变化 */
  fixedOffsets: Record<string, number>;
  /** 设备型号 -> IANA 时区 */
  deviceZones: Record<string, string>;
  /** 区域名（中英文别名）-> IANA 时区 */
  regionAliases: Record<string, string>;
}
