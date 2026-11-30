import { matchedRecordIds, uid } from './ruleEngine'
import type {
  AppState,
  Assignment,
  Conflict,
  Effect,
  Exclusion,
  Plan,
  PlanStats
} from './types'

const emptyStats = (): PlanStats => ({
  added: 0,
  removed: 0,
  excluded: 0,
  alreadyAssigned: 0,
  conflicts: 0,
  exclusionsAdded: 0,
  exclusionsRemoved: 0,
  resolved: 0
})

function isExcluded(state: AppState, recordId: string, categoryId: string): boolean {
  return state.exclusions.some(
    (item) => item.recordId === recordId && item.categoryId === categoryId
  )
}

function findAssignment(
  state: AppState,
  recordId: string,
  categoryId: string
): Assignment | undefined {
  return state.assignments.find(
    (item) => item.recordId === recordId && item.categoryId === categoryId
  )
}

function ruleAssignmentsOf(state: AppState, recordId: string): Assignment[] {
  return state.assignments.filter((item) => item.recordId === recordId && item.origin === 'rule')
}

function finalize(
  type: Plan['type'],
  label: string,
  effects: Effect[],
  stats: PlanStats
): Plan {
  const affectedRecordIds = [...new Set(effects.map((effect) => effect.recordId))]
  return { type, label, effects, stats, affectedRecordIds }
}

export function buildRuleRunPlan(state: AppState, ruleId: string): Plan {
  const rule = state.rules.find((item) => item.id === ruleId)
  const stats = emptyStats()
  const effects: Effect[] = []
  if (!rule) {
    return finalize('rule-run', '规则执行（规则不存在）', effects, stats)
  }

  const matchedIds = matchedRecordIds(state.records, rule)

  for (const recordId of matchedIds) {
    if (isExcluded(state, recordId, rule.categoryId)) {
      stats.excluded += 1
      continue
    }
    if (findAssignment(state, recordId, rule.categoryId)) {
      stats.alreadyAssigned += 1
      continue
    }

    const otherRuleAssignments = ruleAssignmentsOf(state, recordId).filter(
      (item) => item.categoryId !== rule.categoryId
    )

    if (otherRuleAssignments.length > 0) {
      const existing = state.conflicts.find(
        (conflict) => conflict.status === 'pending' && conflict.recordId === recordId
      )
      const conflictId = existing?.id ?? uid('cfl')
      for (const assignment of otherRuleAssignments) {
        const candidateRule = state.rules.find((item) => item.id === assignment.ruleId)
        effects.push({
          recordId,
          action: 'conflict-add',
          conflictId,
          categoryId: assignment.categoryId,
          ruleId: assignment.ruleId,
          reason: candidateRule?.name ?? ''
        })
      }
      effects.push({
        recordId,
        action: 'conflict-add',
        conflictId,
        categoryId: rule.categoryId,
        ruleId: rule.id,
        reason: rule.name
      })
      stats.conflicts += 1
      continue
    }

    effects.push({
      recordId,
      action: 'add-assignment',
      categoryId: rule.categoryId,
      origin: 'rule',
      ruleId: rule.id
    })
    stats.added += 1
  }

  return finalize('rule-run', `执行规则：${rule.name}`, effects, stats)
}

export function buildManualAssignPlan(
  state: AppState,
  recordIds: string[],
  categoryId: string
): Plan {
  const stats = emptyStats()
  const effects: Effect[] = []
  const category = state.categories.find((item) => item.id === categoryId)

  for (const recordId of recordIds) {
    if (isExcluded(state, recordId, categoryId)) {
      stats.excluded += 1
      continue
    }
    if (findAssignment(state, recordId, categoryId)) {
      stats.alreadyAssigned += 1
      continue
    }
    effects.push({ recordId, action: 'add-assignment', categoryId, origin: 'manual' })
    stats.added += 1
  }

  return finalize(
    'manual-assign',
    `手工归入：${category?.name ?? '未知分类'}`,
    effects,
    stats
  )
}

export function buildManualRemovePlan(
  state: AppState,
  recordIds: string[],
  categoryId?: string
): Plan {
  const stats = emptyStats()
  const effects: Effect[] = []

  for (const recordId of recordIds) {
    const targets = state.assignments.filter(
      (item) =>
        item.recordId === recordId && (categoryId === undefined || item.categoryId === categoryId)
    )
    for (const assignment of targets) {
      effects.push({
        recordId,
        action: 'remove-assignment',
        categoryId: assignment.categoryId,
        origin: assignment.origin,
        ruleId: assignment.ruleId
      })
      stats.removed += 1
    }
  }

  return finalize('manual-remove', '手工移除归类', effects, stats)
}

export function buildExcludePlan(
  state: AppState,
  pairs: Array<{ recordId: string; categoryId: string; reason: string }>
): Plan {
  const stats = emptyStats()
  const effects: Effect[] = []

  for (const pair of pairs) {
    if (isExcluded(state, pair.recordId, pair.categoryId)) {
      continue
    }
    const assignment = findAssignment(state, pair.recordId, pair.categoryId)
    if (assignment) {
      effects.push({
        recordId: pair.recordId,
        action: 'remove-assignment',
        categoryId: pair.categoryId,
        origin: assignment.origin,
        ruleId: assignment.ruleId
      })
      stats.removed += 1
    }
    effects.push({
      recordId: pair.recordId,
      action: 'add-exclusion',
      categoryId: pair.categoryId,
      exclusionId: uid('exc'),
      reason: pair.reason
    })
    stats.exclusionsAdded += 1
  }

  return finalize('exclude', '加入排除项', effects, stats)
}

export function buildUnexcludePlan(state: AppState, exclusionIds: string[]): Plan {
  const stats = emptyStats()
  const effects: Effect[] = []

  for (const exclusionId of exclusionIds) {
    const exclusion = state.exclusions.find((item) => item.id === exclusionId)
    if (!exclusion) {
      continue
    }
    effects.push({
      recordId: exclusion.recordId,
      action: 'remove-exclusion',
      categoryId: exclusion.categoryId,
      exclusionId: exclusion.id
    })
    stats.exclusionsRemoved += 1
  }

  return finalize('unexclude', '移出排除项', effects, stats)
}

export function buildConflictResolvePlan(
  state: AppState,
  conflictId: string,
  resolvedCategoryId: string
): Plan {
  const stats = emptyStats()
  const effects: Effect[] = []
  const conflict = state.conflicts.find((item) => item.id === conflictId)
  if (!conflict || conflict.status !== 'pending') {
    return finalize('conflict-resolve', '处理冲突（不可用）', effects, stats)
  }

  for (const assignment of state.assignments.filter(
    (item) =>
      item.recordId === conflict.recordId &&
      item.origin === 'rule' &&
      item.categoryId !== resolvedCategoryId
  )) {
    effects.push({
      recordId: conflict.recordId,
      action: 'remove-assignment',
      categoryId: assignment.categoryId,
      origin: assignment.origin,
      ruleId: assignment.ruleId
    })
    stats.removed += 1
  }

  if (!findAssignment(state, conflict.recordId, resolvedCategoryId)) {
    const candidate = conflict.candidates.find(
      (item) => item.categoryId === resolvedCategoryId
    )
    effects.push({
      recordId: conflict.recordId,
      action: 'add-assignment',
      categoryId: resolvedCategoryId,
      origin: 'rule',
      ruleId: candidate?.ruleId
    })
    stats.added += 1
  }

  effects.push({
    recordId: conflict.recordId,
    action: 'conflict-resolve',
    conflictId: conflict.id,
    categoryId: resolvedCategoryId
  })
  stats.resolved += 1

  return finalize('conflict-resolve', '解决归类冲突', effects, stats)
}

export function buildDeleteRulePlan(state: AppState, ruleId: string): Plan {
  const stats = emptyStats()
  const effects: Effect[] = []
  const rule = state.rules.find((item) => item.id === ruleId)
  if (!rule) {
    return finalize('delete-rule', '删除规则（规则不存在）', effects, stats)
  }

  for (const assignment of state.assignments.filter((item) => item.ruleId === ruleId)) {
    effects.push({
      recordId: assignment.recordId,
      action: 'remove-assignment',
      categoryId: assignment.categoryId,
      origin: assignment.origin,
      ruleId: assignment.ruleId
    })
    stats.removed += 1
  }

  for (const conflict of state.conflicts.filter((item) =>
    item.candidates.some((candidate) => candidate.ruleId === ruleId)
  )) {
    const remaining = conflict.candidates.filter((candidate) => candidate.ruleId !== ruleId)
    effects.push({
      recordId: conflict.recordId,
      action: 'conflict-remove',
      conflictId: conflict.id,
      reason: JSON.stringify({ conflict, remainingCategoryIds: remaining.map((c) => c.categoryId) })
    })
  }

  return finalize('delete-rule', `删除规则：${rule.name}`, effects, stats)
}

export function buildDeleteCategoryPlan(state: AppState, categoryId: string): Plan {
  const stats = emptyStats()
  const effects: Effect[] = []
  const category = state.categories.find((item) => item.id === categoryId)

  for (const assignment of state.assignments.filter((item) => item.categoryId === categoryId)) {
    effects.push({
      recordId: assignment.recordId,
      action: 'remove-assignment',
      categoryId,
      origin: assignment.origin,
      ruleId: assignment.ruleId
    })
    stats.removed += 1
  }
  for (const exclusion of state.exclusions.filter((item) => item.categoryId === categoryId)) {
    effects.push({
      recordId: exclusion.recordId,
      action: 'remove-exclusion',
      categoryId,
      exclusionId: exclusion.id
    })
    stats.exclusionsRemoved += 1
  }
  for (const conflict of state.conflicts.filter((item) =>
    item.candidates.some((candidate) => candidate.categoryId === categoryId)
  )) {
    effects.push({
      recordId: conflict.recordId,
      action: 'conflict-remove',
      conflictId: conflict.id,
      reason: JSON.stringify({ conflict })
    })
  }

  return finalize('delete-category', `删除分类：${category?.name ?? '未知分类'}`, effects, stats)
}

export function emptyExclusion(): Exclusion {
  return { id: uid('exc'), recordId: '', categoryId: '', reason: '', createdAt: '' }
}

export function pendingConflictCount(state: AppState): number {
  return state.conflicts.filter((item): item is Conflict => item.status === 'pending').length
}
