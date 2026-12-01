import { setCellValue } from './rules'
import type {
  AppDataSnapshot,
  CellIssue,
  ManualDecision,
  PendingReview,
  RuleId,
} from './types'

export type IssueAction = RuleId | 'keep'

export function cloneSnapshot(snapshot: AppDataSnapshot): AppDataSnapshot {
  return structuredClone(snapshot)
}

export function buildBatchPlan(issues: CellIssue[]): {
  lowRisk: CellIssue[]
  pending: PendingReview[]
} {
  const lowRisk = issues.filter((issue) => !issue.conflict && issue.risk === 'low')
  const pending = issues
    .filter((issue) => issue.conflict || issue.risk === 'high')
    .map<PendingReview>((issue) => ({
      id: `pending::${issue.key}`,
      issue,
      kind: issue.conflict ? 'conflict' : 'high-risk',
    }))
  return { lowRisk, pending }
}

export function applyBatch(snapshot: AppDataSnapshot, issues: CellIssue[]): {
  snapshot: AppDataSnapshot
  appliedCount: number
  queued: PendingReview[]
} {
  const plan = buildBatchPlan(issues)
  const next = cloneSnapshot(snapshot)
  const now = new Date().toISOString()

  for (const issue of plan.lowRisk) {
    next.datasets = setCellValue(next.datasets, issue, issue.suggestedValue)
    next.decisions[issue.key] = {
      type: 'resolved',
      ruleId: issue.recommendedRuleId,
      at: now,
    }
  }

  const queuedKeys = new Set(plan.pending.map((item) => item.issue.key))
  next.pendingReviews = [
    ...next.pendingReviews.filter((item) => !queuedKeys.has(item.issue.key)),
    ...plan.pending,
  ]

  return { snapshot: next, appliedCount: plan.lowRisk.length, queued: plan.pending }
}

export function applyIssueAction(
  snapshot: AppDataSnapshot,
  issue: CellIssue,
  action: IssueAction,
): AppDataSnapshot {
  const next = cloneSnapshot(snapshot)
  const now = new Date().toISOString()
  const decision: ManualDecision = action === 'keep'
    ? { type: 'kept', at: now }
    : { type: 'resolved', ruleId: action, at: now }

  if (action !== 'keep') {
    const hit = issue.hits.find((candidate) => candidate.ruleId === action)
    const value = hit?.suggestedValue ?? issue.suggestedValue
    next.datasets = setCellValue(next.datasets, issue, value)
  }

  next.decisions[issue.key] = decision
  next.pendingReviews = next.pendingReviews.filter((item) => item.issue.key !== issue.key)
  return next
}

export function removePendingReview(
  snapshot: AppDataSnapshot,
  pendingId: string,
): AppDataSnapshot {
  const next = cloneSnapshot(snapshot)
  next.pendingReviews = next.pendingReviews.filter((item) => item.id !== pendingId)
  return next
}
