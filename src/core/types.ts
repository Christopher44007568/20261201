/** 列角色：决定该列参与哪种假名化映射 */
export type ColumnRole = 'none' | 'entityKey' | 'name' | 'id' | 'address';

/** 假名化策略 */
export type PolicyKind =
  | 'token' // 可逆：令牌库
  | 'fpe' // 格式保留替换（不可逆）
  | 'hash'; // 不可逆：加盐哈希

export const REVERSIBLE_POLICIES: ReadonlySet<PolicyKind> = new Set(['token']);

export function isReversible(policy: PolicyKind): boolean {
  return REVERSIBLE_POLICIES.has(policy);
}

/** 参与假名化的字段角色（entityKey 本身也按 id 策略脱敏） */
export type MaskableRole = 'name' | 'id' | 'address' | 'entityKey';

export interface TableColumn {
  name: string;
  role: ColumnRole;
}

export interface LocalTable {
  id: string;
  name: string;
  columns: TableColumn[];
  /** 行数据：与 columns 等长 */
  rows: string[][];
}

export interface RolePolicy {
  name: PolicyKind;
  id: PolicyKind;
  address: PolicyKind;
}

export interface EngineConfig {
  salt: string;
  policies: RolePolicy;
}

/** 令牌库条目：original -> token（按角色分桶） */
export interface VaultEntry {
  role: MaskableRole;
  original: string;
  token: string;
}

export interface VaultData {
  version: 1;
  entries: VaultEntry[];
}

export interface CellIssue {
  table: string;
  row: number;
  column: string;
  reason: string;
}

export interface MaskedTableResult {
  tableId: string;
  tableName: string;
  columns: string[];
  rows: string[][];
  /** 本次新生成的令牌（仅 token 策略） */
  newTokens: VaultEntry[];
  skippedMissing: number;
  collisionsResolved: number;
}
