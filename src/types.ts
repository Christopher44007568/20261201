/**
 * 领域模型类型定义。
 *
 * 核心设计：批注与审阅状态不绑定「某次 diff 的数组下标」，
 * 而是绑定到具有稳定身份（sid）的语义片段。语义片段在三个版本间
 * 通过文本对齐继承同一 sid，因此条款新增后再删改，批注仍然落在
 * 同一语义片段上，列表筛选与虚拟化均不会导致丢失。
 */

/** 版本槽位：最多导入三个连续版本，按时间顺序排列。 */
export type VersionSlot = 0 | 1 | 2

/** 片段在单次版本跃迁中的变化类型。 */
export type ChangeKind = 'add' | 'del' | 'replace' | 'context'

/** 审阅处理状态。 */
export type ReviewStatus = 'pending' | 'confirmed' | 'resolved'

/** 单个语义片段：条款内最小可批注单位（分句/分项）。 */
export interface Segment {
  /** 稳定身份标识，跨版本继承，批注锚点。 */
  sid: string
  /** 归一化后的文本，用于跨版本对齐匹配。 */
  norm: string
  /** 展示用原文（含标点）。 */
  text: string
}

/** 一次版本跃迁内的逐字符差异（替换片段的红线细节）。 */
export interface InlineChange {
  kind: 'context' | 'add' | 'del'
  text: string
}

/** 条款在单个版本中的视图。 */
export interface ArticleVersion {
  slot: VersionSlot
  /** 该版本是否包含此条款（删除后为 null）。 */
  exists: boolean
  title: string
  body: string
  segments: Segment[]
}

/** 单次版本跃迁（v0→v1、v1→v2）中的一个差异片段。 */
export interface DiffFragment {
  /** 关联的稳定语义片段 id（上下文/新增/删除/替换均有归属）。 */
  sid: string
  kind: ChangeKind
  /** 跃迁序号：0 表示 v0→v1，1 表示 v1→v2。 */
  transition: number
  /** 删除侧/旧文本（del、replace 时有值）。 */
  oldText: string
  /** 新增侧/新文本（add、replace 时有值）。 */
  newText: string
  /** replace 时的字符级红线；其余情况为 null。 */
  inline: InlineChange[] | null
}

/** 对齐后的条款：聚合三个版本与全部跃迁差异。 */
export interface AlignedArticle {
  /** 条款编号，如 第三条、3.2。 */
  number: string
  /** 排序权重，从条款编号解析。 */
  order: number
  versions: ArticleVersion[]
  fragments: DiffFragment[]
  /** 该条款是否在任一跃迁中发生过变化。 */
  changed: boolean
}

/** 导入的法规版本。 */
export interface RegulationVersion {
  slot: VersionSlot
  label: string
  importedAt: number
  rawText: string
}

/** 批注。 */
export interface Annotation {
  id: string
  sid: string
  transition: number
  kind: ChangeKind
  createdAt: number
  author: string
  content: string
  status: ReviewStatus
  /** 锚定快照，便于在原片段被彻底删除时仍可追溯。 */
  anchorText: string
}

/** 片段级审阅状态键：sid + 跃迁。 */
export type FragmentStateKey = string

export const fragmentStateKey = (sid: string, transition: number): FragmentStateKey =>
  `${sid}#t${transition}`

/** 本地持久化的完整数据负载。 */
export interface PersistedState {
  versions: RegulationVersion[]
  annotations: Annotation[]
  fragmentStatus: Record<FragmentStateKey, ReviewStatus>
}
