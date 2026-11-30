/**
 * 行政区划代码归一器核心类型定义。
 * 所有数据均来自用户在浏览器中导入的文件，不包含任何网络请求。
 */

/** 历史/现行代码表中的一行（某一年某版本的代码快照） */
export interface DivisionRecord {
  /** 行政区划代码，例如 500232 */
  code: string;
  /** 区划名称，例如 武隆县 */
  name: string;
  /** 上级代码，例如 500000；顶级区划可为空字符串 */
  parentCode: string;
  /** 快照年份/版本，例如 1990、2005、2024 */
  year: number;
}

/** 显式变更事件（来自事件表导入，或由快照自动推导） */
export interface ChangeEvent {
  /** 事件生效年份 */
  year: number;
  /** 变更前代码；废止/拆分场景必填 */
  oldCode: string;
  /** 变更后代码；新设场景可为空字符串 */
  newCode: string;
  /** 事件类型 */
  type: ChangeEventType;
  /** 变更前名称（可空） */
  oldName: string;
  /** 变更后名称（可空） */
  newName: string;
  /** 依据说明，例如 撤县设区、国函〔2016〕... 等用户提供的依据 */
  reason: string;
  /** 来源：auto 表示由快照推导，manual 表示来自显式事件表 */
  source: 'auto' | 'manual';
}

export type ChangeEventType =
  | 'rename' // 同代码改名
  | 'recode' // 同实体换代码
  | 'restructure' // 撤县设区/撤市设区等建制调整（伴随换代码）
  | 'split' // 一拆多
  | 'merge' // 多合一
  | 'move' // 上下级关系变化
  | 'abolish' // 废止且无明确后继
  | 'establish'; // 新设

/** 变更图中的一条边：旧代码 -> 新代码 */
export interface TransitionEdge {
  from: string;
  to: string;
  year: number;
  type: ChangeEventType;
  reason: string;
  source: 'auto' | 'manual';
  oldName: string;
  newName: string;
}

/** 业务记录（待归一的输入） */
export interface BusinessRecord {
  /** 行号（从 1 开始，含表头偏移由导入层负责） */
  rowIndex: number;
  /** 业务记录原始代码列 */
  originalCode: string;
  /** 业务记录名称列（可空，用于同名消歧） */
  name: string;
  /** 业务记录上级代码列（可空，用于上下级消歧） */
  parentCode: string;
  /** 业务年份列（可空，用于沿变更链定位到对应年代） */
  bizYear: number | null;
  /** 原始行全部字段，导出时原样保留 */
  raw: Record<string, string>;
}

export type MappingStatus =
  | 'current' // 原代码即现行代码
  | 'mapped' // 唯一自动归一
  | 'ambiguous' // 存在多个候选，需人工决定
  | 'unresolved' // 无法判定
  | 'manual'; // 已由用户手工决定

/** 一条映射依据 */
export interface MappingEvidence {
  /** 依据类型 */
  kind: 'current-match' | 'event' | 'name-match' | 'manual' | 'none';
  year?: number;
  oldCode?: string;
  newCode?: string;
  oldName?: string;
  newName?: string;
  eventType?: ChangeEventType;
  reason?: string;
  source?: 'auto' | 'manual';
  detail: string;
}

/** 归一候选 */
export interface MappingCandidate {
  code: string;
  name: string;
  parentCode: string;
  /** 该候选的置信度说明 */
  score: number;
  /** 为什么推荐该候选 */
  rationale: string;
  evidence: MappingEvidence[];
}

/** 单条业务记录的归一结果 */
export interface MappingResult {
  rowIndex: number;
  originalCode: string;
  name: string;
  /** 最终映射代码；未决时为空字符串 */
  finalCode: string;
  finalName: string;
  status: MappingStatus;
  evidence: MappingEvidence[];
  candidates: MappingCandidate[];
}

/** 手工决定（持久化到 localStorage） */
export interface ManualDecision {
  originalCode: string;
  finalCode: string;
  finalName: string;
  note: string;
  decidedAt: string;
  /** applyToAll=true 时，同一原代码的所有记录共用此决定 */
  applyToAll: boolean;
}
