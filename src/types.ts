export type RuleCode = 'duplicate' | 'timezone' | 'unit' | 'range';

export type TimezoneState = 'explicit' | 'inferred' | 'missing';

export interface Reading {
  id: number;
  parameter: string;
  value: number | null;
  unit: string;
  rawValue: string;
  sourceRow: number;
  ruleId: string | null;
}

export interface ObservationRecord {
  id: number;
  station: string;
  device: string;
  timestamp: string;
  timezone: string;
  timezoneState: TimezoneState;
  readings: Reading[];
  flags: RuleCode[];
  sourceStartRow: number;
}

export type RuleCounts = Record<RuleCode, number>;

export interface FilterState {
  search: string;
  rules: RuleCode[];
  unit: string;
  onlyFlagged: boolean;
}

export interface CalibrationInfo {
  ruleCount: number;
  stationCount: number;
  deviceCount: number;
  parameterCount: number;
  defaultTimezone: string;
  warnings: string[];
}

export interface DatasetSummary {
  recordCount: number;
  readingCount: number;
  flaggedCount: number;
  ruleCounts: RuleCounts;
  calibration: CalibrationInfo | null;
  csvName: string;
  importedAt: number | null;
  sourceBytes: number;
  importMs: number;
  fingerprint: string;
}

export interface RecordPage {
  records: ObservationRecord[];
  total: number;
  filteredCount: number;
  page: number;
  pageSize: number;
}

export interface TransactionSummary {
  id: number;
  label: string;
  detail: string;
  rule: RuleCode | null;
  affected: number;
  createdAt: number;
  beforeFingerprint: string;
  afterFingerprint: string;
  beforeRuleCounts: RuleCounts;
  afterRuleCounts: RuleCounts;
}

export interface HistoryState {
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
  entries: TransactionSummary[];
  cursor: number;
}

export interface AppSnapshot {
  summary: DatasetSummary;
  page: RecordPage;
  history: HistoryState;
  filter: FilterState;
}

export type BulkOperation =
  | { rule: 'timezone'; timezone: string }
  | { rule: 'unit'; targetUnit?: string }
  | { rule: 'range'; strategy: 'clamp' }
  | { rule: 'duplicate'; strategy: 'keep-first' | 'keep-last' };

export interface BulkRequest {
  rule: RuleCode;
  scope: 'filtered' | 'all';
  operation: BulkOperation;
}

export interface RecordUpdate {
  id: number;
  station: string;
  device: string;
  timestamp: string;
  timezone: string;
  timezoneConfirmed?: boolean;
  readings: Array<{
    id: number;
    parameter: string;
    value: string;
    unit: string;
    delete?: boolean;
  }>;
}

export type WorkerRequest =
  | {
      type: 'import';
      id: number;
      csv: File;
      calibration: File | null;
    }
  | {
      type: 'demo';
      id: number;
      sizeMb: number;
    }
  | {
      type: 'sample';
      id: number;
    }
  | {
      type: 'query';
      id: number;
      filter: FilterState;
      page: number;
      pageSize?: number;
    }
  | { type: 'update-record'; id: number; update: RecordUpdate }
  | { type: 'bulk'; id: number; request: BulkRequest }
  | { type: 'undo'; id: number }
  | { type: 'redo'; id: number }
  | { type: 'reset'; id: number }
  | { type: 'fingerprint'; id: number };

export type WorkerPayload = WorkerRequest extends infer Request
  ? Request extends unknown
    ? Omit<Request, 'id'>
    : never
  : never;

export type WorkerEvent =
  | {
      type: 'progress';
      phase: 'reading' | 'parsing' | 'indexing' | 'filtering' | 'working';
      percent: number;
      message: string;
      rows: number;
      bytes: number;
    }
  | { type: 'response'; id: number; snapshot: AppSnapshot; notice?: string }
  | {
      type: 'fingerprint';
      id: number;
      fingerprint: string;
      ruleCounts: RuleCounts;
      readingCount: number;
    }
  | { type: 'error'; id: number; message: string; detail?: string };

export const RULE_META: Record<
  RuleCode,
  { label: string; short: string; description: string; color: string }
> = {
  duplicate: {
    label: '重复采样',
    short: '重复',
    description: '同一站点、设备、时间与参数出现多条采样',
    color: '#f3a74f',
  },
  timezone: {
    label: '时区不明',
    short: '时区',
    description: '时间戳未携带偏移，且缺少可靠时区声明',
    color: '#bd8cff',
  },
  unit: {
    label: '单位冲突',
    short: '单位',
    description: '参数单位不一致，或单位不在校准允许范围',
    color: '#4fc3d9',
  },
  range: {
    label: '越界值',
    short: '越界',
    description: '校准后的值超出参数上下限',
    color: '#f26d78',
  },
};

export const EMPTY_FILTER: FilterState = {
  search: '',
  rules: [],
  unit: '',
  onlyFlagged: false,
};

export const EMPTY_COUNTS: RuleCounts = {
  duplicate: 0,
  timezone: 0,
  unit: 0,
  range: 0,
};
