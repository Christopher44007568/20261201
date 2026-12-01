export interface RawRow {
  /** 1-based 数据行号（不含表头，含空行计数） */
  rowIndex: number;
  /** 表头 -> 单元格文本（已去除两端空白） */
  values: Record<string, string>;
}

export interface DuplicateGroup {
  /** 复合对齐键的序列化形式 */
  key: string;
  keyParts: string[];
  rows: RawRow[];
}

export interface Round {
  id: string;
  name: string;
  fileLabel: string;
  importedAt: number;
  headers: string[];
  rows: RawRow[];
  idColumn: string;
  itemColumn: string | null;
  /** 重复对齐键分组；存在未解决分组时该轮次阻止自动对齐 */
  duplicateGroups: DuplicateGroup[];
  /** 已解决分组：序列化键 -> 选中的 rowIndex */
  resolutions: Record<string, number>;
}

export interface FieldChange {
  field: string;
  prev: string;
  next: string;
  contradiction: boolean;
}

export type PairChangeKind = 'added' | 'removed' | 'changed' | 'unchanged';

export interface PairDiff {
  key: string;
  keyParts: string[];
  kind: PairChangeKind;
  fields: FieldChange[];
  hasContradiction: boolean;
  prevRow: RawRow | null;
  nextRow: RawRow | null;
}

export interface AlignedRecord {
  key: string;
  keyParts: string[];
  facilityId: string;
  item: string | null;
  /** 轮次 id -> 行（未参与对齐或缺失为 null） */
  byRound: Record<string, RawRow | null>;
  firstRoundId: string;
  lastRoundId: string;
}

export interface AlignmentResult {
  /** 被阻止自动对齐的轮次 id（含未解决重复键） */
  blockedRoundIds: string[];
  records: AlignedRecord[];
  /** 相邻轮次差异，键为 `${prevRoundId}->${nextRoundId}` */
  pairDiffs: Record<string, PairDiff[]>;
  activeRoundIds: string[];
}

export interface AlignSettings {
  /** 不可变字段：值发生变化即判定为相邻轮次矛盾 */
  immutableFields: string[];
  /** 状态列（可选） */
  statusColumn: string | null;
  /** 终态值集合，例如 已报废 / 已拆除 */
  terminalStatuses: string[];
  /** 回退到这些值视为矛盾，例如 正常 / 在用 */
  revertedStatuses: string[];
}

/** 备注键：相邻轮次对 + 记录键 + 字段 */
export type NoteMap = Record<string, string>;

export interface PersistedState {
  version: 1;
  rounds: Round[];
  settings: AlignSettings;
  notes: NoteMap;
}
