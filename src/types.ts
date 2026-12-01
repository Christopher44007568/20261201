/** 归并后的规范字段（用户通过映射把各批次列名对应到这些字段） */
export const CANONICAL_FIELDS = [
  { key: 'sampleId', label: '样本号', required: true },
  { key: 'collectedAt', label: '采集时间', required: true },
  { key: 'subjectBatch', label: '受试批次', required: true },
  { key: 'containerCapacity', label: '容器容量', required: true },
] as const

export type CanonicalKey = (typeof CANONICAL_FIELDS)[number]['key']

export const CANONICAL_LABELS: Record<CanonicalKey, string> = {
  sampleId: '样本号',
  collectedAt: '采集时间',
  subjectBatch: '受试批次',
  containerCapacity: '容器容量',
}

/** 一个已上传的批次文件 */
export interface BatchFile {
  id: string
  name: string
  headers: string[]
  rows: string[][]
  /** 规范字段 -> 原始列名；未映射的规范字段为 null */
  mapping: Record<CanonicalKey, string | null>
  mappingDone: boolean
}

/** 记录来源：文件 + 原始行号（数据行从 1 开始，不含表头） */
export interface Provenance {
  fileId: string
  fileName: string
  rowNumber: number
}

/** 一条规范化后的记录 */
export interface CanonRecord {
  uid: string
  values: Record<CanonicalKey, string>
  provenance: Provenance
}

/** 同一字段上的取值分歧 */
export interface FieldDiff {
  field: CanonicalKey
  left: string
  right: string
}

export type ResolutionKind = 'keep-left' | 'keep-right' | 'manual' | 'new-version'

export interface Resolution {
  kind: ResolutionKind
  /** kind === 'manual' 时的手工改写值 */
  manualValues?: Record<CanonicalKey, string>
}

/** 一组重复样本（同一样本号出现多条记录） */
export interface ConflictGroup {
  sampleId: string
  records: CanonRecord[]
  /** 首条记录与其余记录之间逐字段的差异 */
  diffs: FieldDiff[]
  resolution: Resolution | null
}

/** 归并结果中的一行输出 */
export interface MergedRow {
  values: Record<CanonicalKey, string>
  /** 版本号：同一样本号建立新版本时递增 */
  version: number
  sources: Provenance[]
  /** 该行由何种消解方式产生；唯一记录为 'unique' */
  resolvedBy: ResolutionKind | 'unique'
}
