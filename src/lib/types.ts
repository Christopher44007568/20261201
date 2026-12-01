export type Locale = 'zh' | 'en' | 'fr'

export type RuleId = 'missing' | 'range' | 'skip'

export type RiskLevel = 'low' | 'high'

export type ViewName = 'overview' | 'rules' | 'review'

export type FieldType = 'number' | 'text' | 'category'

export type SkipOperator = 'equals' | 'not_equals' | 'gt' | 'gte' | 'lt' | 'lte' | 'empty'

export interface SkipCondition {
  field: string
  operator: SkipOperator
  value?: string | number
  description: string
}

export interface FieldDefinition {
  key: string
  label: string
  labels: Record<Locale, string>
  aliases: string[]
  type: FieldType
  required: boolean
  unit?: string
  inferredUnit?: string
  min?: number
  max?: number
  missingValues?: string[]
  skipWhen?: SkipCondition
}

export interface Codebook {
  id: string
  name: string
  version: string
  updatedAt: string
  missingMarkers: string[]
  fields: FieldDefinition[]
}

export interface SurveyRow {
  id: string
  values: Record<string, string>
}

export interface Dataset {
  id: string
  name: string
  locale: Locale
  delimiter: string
  headers: string[]
  columnMap: Record<string, string>
  unknownHeaders: string[]
  rows: SurveyRow[]
  importedAt: string
}

export interface RuleDefinition {
  id: RuleId
  name: string
  description: string
  risk: RiskLevel
  enabled: boolean
  actionLabel: string
}

export interface RuleHit {
  id: string
  cellKey: string
  datasetId: string
  fileName: string
  rowId: string
  rowNumber: number
  fieldKey: string
  fieldLabel: string
  rawValue: string
  ruleId: RuleId
  ruleName: string
  priority: number
  risk: RiskLevel
  message: string
  suggestedValue: string
  actionLabel: string
}

export interface CellIssue {
  key: string
  datasetId: string
  fileName: string
  rowId: string
  rowNumber: number
  respondentId: string
  village: string
  fieldKey: string
  fieldLabel: string
  rawValue: string
  hits: RuleHit[]
  conflict: boolean
  recommendedRuleId: RuleId
  suggestedValue: string
  risk: RiskLevel
  unit?: string
}

export interface ManualDecision {
  type: 'kept' | 'resolved'
  ruleId?: RuleId
  at: string
}

export type PendingKind = 'conflict' | 'high-risk'

export interface PendingReview {
  id: string
  issue: CellIssue
  kind: PendingKind
}

export interface ActivityEntry {
  id: string
  message: string
  detail: string
  at: string
  tone: 'neutral' | 'success' | 'warning'
}

export interface UnitInference {
  fieldKey: string
  label: string
  unit: string
  source: 'codebook' | 'inferred'
  confidence: number
  sampleSize: number
}

export interface MissingInference {
  marker: string
  count: number
  fields: string[]
}

export interface AppDataSnapshot {
  datasets: Dataset[]
  decisions: Record<string, ManualDecision>
  pendingReviews: PendingReview[]
  rules?: RuleDefinition[]
}

export interface ImportResult {
  dataset: Dataset
  warnings: string[]
}
