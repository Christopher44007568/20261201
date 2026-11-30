/**
 * 规则驱动的异常值区间修复建议器 —— 核心类型定义。
 * 全部为纯本地数据结构，不依赖任何后端或平台 API。
 */

/** 记录生命周期状态（由数据维护者标注，属于规则输入的一部分）。 */
export type RecordStatus = 'active' | 'draft' | 'archived' | 'excluded';

/** 修复动作类别：保持 / 截断 / 插值 / 替换 / 排除。 */
export type ActionKind = 'keep' | 'clip' | 'interpolate' | 'replace' | 'exclude';

/** 证据严重度（仅用于排序与展示，不参与裁决）。 */
export type Severity = 'info' | 'warning' | 'critical';

/** 规则来源标识，对应多源异常证据的五个来源。 */
export type RuleId =
  | 'limit'
  | 'quantile'
  | 'neighbor'
  | 'group'
  | 'status'
  | 'missing'
  | 'zerocolumn';

/** 一条输入记录。value 为 null 表示空值；0 是真实零，与空值严格区分。 */
export interface DataRecord {
  id: string;
  group: string;
  /** 序列顺序（相邻序列规则依赖该字段），越小越靠前。 */
  seq: number;
  value: number | null;
  status: RecordStatus;
}

/** 按组配置的阈值；缺省组使用 default 组配置。 */
export interface GroupRule {
  /** 硬下限，null 表示不限。边界值（恰好等于上下限）判定为合法。 */
  lowerLimit: number | null;
  /** 硬上限，null 表示不限。 */
  upperLimit: number | null;
  /** 下分位数（0~1），用于分位数区间规则。 */
  lowerQuantile: number;
  /** 上分位数（0~1）。 */
  upperQuantile: number;
  /** 分组上下文规则：与组均值的偏差超过 zScoreThreshold 倍标准差即告警。 */
  zScoreThreshold: number;
  /** 相邻序列规则：偏离相邻有效值均值超过该倍数（按组内标准差）即告警。 */
  neighborSigma: number;
  /** 启用的规则来源，便于按组关闭单一证据源。 */
  enabledRules: RuleId[];
}

/** 一条异常证据。同一记录可有多条来源不同的证据，必须并列展示。 */
export interface Evidence {
  rule: RuleId;
  severity: Severity;
  /** 人类可读的证据描述（中文）。 */
  message: string;
  /** 结构化事实，供审计与证据链核验。 */
  facts: Record<string, number | string | boolean | null>;
  /** 该证据给出的修复候选；单个证据可能给出多个候选（如截断与插值）。 */
  candidates: Candidate[];
}

/** 修复候选。多条互斥候选并存即构成规则冲突，由用户裁决。 */
export interface Candidate {
  action: ActionKind;
  /** 建议值；exclude 动作为 null。 */
  suggestedValue: number | null;
  /** 产生该候选的证据规则来源。 */
  sourceRule: RuleId;
  reason: string;
}

/** 组内统计量（仅由 active 且非空、非真实零列处理后的记录参与计算）。 */
export interface GroupStats {
  group: string;
  count: number;
  mean: number | null;
  std: number | null;
  median: number | null;
  lowerQuantileValue: number | null;
  upperQuantileValue: number | null;
  /** 整列（该组序列）是否全部为零或空，用于整列为零的专门处理。 */
  allZero: boolean;
  /** 参与统计的记录 id（按 seq 排序）。 */
  memberIds: string[];
}

/** 单条记录的完整评估结果。 */
export interface RecordAssessment {
  recordId: string;
  group: string;
  evidences: Evidence[];
  /** 全部去重后的候选，按优先级排序；冲突时长度 >= 2 且动作互斥。 */
  candidates: Candidate[];
  /** 是否存在规则冲突（两个及以上不同的非 keep 动作）。 */
  hasConflict: boolean;
  /** 引擎默认建议（仅作默认选中，不掩盖冲突）。 */
  defaultAction: ActionKind;
  /** 评估时使用的引擎版本戳，用于增量重算追踪。 */
  version: number;
}

/** 一次采纳快照，支持整批一次回滚与审计核验。 */
export interface Adoption {
  id: string;
  recordId: string;
  group: string;
  originalValue: number | null;
  originalStatus: RecordStatus;
  action: ActionKind;
  suggestedValue: number | null;
  /** 采纳时该记录的证据快照（证据链），用于审计一致性核验。 */
  evidenceSnapshot: Evidence[];
  adoptedAt: number;
  batchId: string;
}

/** 审计核验结果条目。 */
export interface AuditEntry {
  adoptionId: string;
  recordId: string;
  ok: boolean;
  problems: string[];
}

export interface AuditReport {
  ok: boolean;
  adoptedCount: number;
  entries: AuditEntry[];
}
