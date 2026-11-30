/** 编号规则版本：定义归一化管线中各变换是否启用及其参数 */
export interface RuleVersion {
  id: string
  label: string
  /** 大小写归一：upper | lower | off */
  caseMode: 'upper' | 'lower' | 'off'
  /** 分隔符归一：把所有分隔符统一为该字符；空串表示移除 */
  separator: string
  /** 数字段补零宽度，0 表示不处理 */
  padWidth: number
  /** 批次前缀别名表：alias -> canonical */
  prefixAliases: Record<string, string>
}

/** 规则优先级：归一化步骤的应用顺序（影响中间键，进而影响冲突判定） */
export type NormalizerStep = 'alias' | 'case' | 'separator' | 'pad'

export interface RuleConfig {
  versionId: string
  stepOrder: NormalizerStep[]
}

export interface SampleRow {
  /** 全局唯一行号：批次索引 * 大基数 + 行内序号 */
  uid: number
  batchId: string
  rowIndex: number
  /** 原始编号（不可变） */
  rawId: string
  /** 业务字段（动态列） */
  fields: Record<string, string>
  /** 是否已发布：已发布编号禁止被静默重写 */
  published: boolean
}

export type VariantKind = 'case' | 'separator' | 'padding' | 'alias' | 'exact'

/** 归一化结果 */
export interface NormalizeResult {
  /** 全量归一后的规范键 */
  canonicalKey: string
  /** 逐步归一产生的中间键，用于判定变体来源 */
  stepKeys: Record<NormalizerStep, string>
  /** 相对原始值发生了哪些变换 */
  appliedSteps: NormalizerStep[]
}

export type CandidateKind =
  | 'valid-variant' // 有效变体：同一规范键、原始写法不同、业务字段一致
  | 'true-duplicate' // 真正重复：规范键与业务字段完全一致（含写法相同的多余行）
  | 'false-positive' // 误报：规范键相同但业务字段冲突，不得合并

export interface CandidateGroup {
  id: string
  canonicalKey: string
  kind: CandidateKind
  memberUids: number[]
  /** 组内检测到的变体成因 */
  variantKinds: VariantKind[]
  /** 业务字段冲突详情（误报时非空） */
  conflicts: FieldConflict[]
}

export interface FieldConflict {
  field: string
  values: Record<string, number[]> // value -> uids
}

export interface ScanProgress {
  processed: number
  total: number
  done: boolean
  /** 扫描期间观测到的最长主线程任务耗时 ms */
  maxChunkMs: number
}

export interface MergeDecision {
  groupId: string
  canonicalKey: string
  memberUids: number[]
  kind: CandidateKind
}

/** 一次事务：批量确认的集合，可整体撤销 */
export interface Transaction {
  id: string
  createdAt: number
  ruleVersionId: string
  decisions: MergeDecision[]
  /** 事务内被重写的行：uid -> 原编号（撤销时恢复） */
  rewrites: { uid: number; from: string; to: string }[]
  /** 因发布保护被跳过的行 */
  skippedPublished: number[]
  undone: boolean
}
