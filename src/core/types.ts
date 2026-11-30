export interface FeedbackRecord {
  id: string
  title: string
  source: string
  region: string
  amount: number
  tags: string[]
  createdAt: string
}

export interface Category {
  id: string
  name: string
  color: string
}

export type RuleOperator =
  | 'contains'
  | 'not_contains'
  | 'equals'
  | 'in'
  | 'gt'
  | 'lt'

export type RuleField = 'title' | 'source' | 'region' | 'tags' | 'amount'

export interface RuleCondition {
  field: RuleField
  operator: RuleOperator
  value: string
}

export interface Rule {
  id: string
  name: string
  categoryId: string
  conditions: RuleCondition[]
  enabled: boolean
  createdAt: string
}

export type AssignmentOrigin = 'rule' | 'manual'

export interface Assignment {
  recordId: string
  categoryId: string
  origin: AssignmentOrigin
  ruleId?: string
}

export interface Exclusion {
  id: string
  recordId: string
  categoryId: string
  reason: string
  createdAt: string
}

export interface ConflictCandidate {
  categoryId: string
  ruleId: string
  ruleName: string
}

export interface Conflict {
  id: string
  recordId: string
  batchId: string
  candidates: ConflictCandidate[]
  status: 'pending' | 'resolved'
  resolvedCategoryId?: string
  createdAt: string
}

export type EffectAction =
  | 'add-assignment'
  | 'remove-assignment'
  | 'add-exclusion'
  | 'remove-exclusion'
  | 'conflict-add'
  | 'conflict-remove'
  | 'conflict-resolve'

export interface Effect {
  recordId: string
  action: EffectAction
  categoryId?: string
  origin?: AssignmentOrigin
  ruleId?: string
  exclusionId?: string
  reason?: string
  conflictId?: string
}

export type BatchType =
  | 'rule-run'
  | 'manual-assign'
  | 'manual-remove'
  | 'exclude'
  | 'unexclude'
  | 'conflict-resolve'
  | 'delete-category'
  | 'delete-rule'

export interface BatchEntry {
  id: string
  type: BatchType
  label: string
  createdAt: string
  undone: boolean
  effects: Effect[]
  affectedCount: number
}

export interface PlanStats {
  added: number
  removed: number
  excluded: number
  alreadyAssigned: number
  conflicts: number
  exclusionsAdded: number
  exclusionsRemoved: number
  resolved: number
}

export interface Plan {
  type: BatchType
  label: string
  effects: Effect[]
  stats: PlanStats
  affectedRecordIds: string[]
}

export interface AppState {
  records: FeedbackRecord[]
  categories: Category[]
  rules: Rule[]
  assignments: Assignment[]
  exclusions: Exclusion[]
  conflicts: Conflict[]
  batches: BatchEntry[]
}
