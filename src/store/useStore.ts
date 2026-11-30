import { computed, reactive, watch } from 'vue'
import { applyEffect, undoEffect } from '../core/effects'
import {
  buildConflictResolvePlan,
  buildDeleteCategoryPlan,
  buildDeleteRulePlan,
  buildExcludePlan,
  buildManualAssignPlan,
  buildManualRemovePlan,
  buildRuleRunPlan,
  buildUnexcludePlan
} from '../core/planner'
import { uid } from '../core/ruleEngine'
import { buildSeedState } from '../core/seed'
import type { AppState, BatchEntry, Plan } from '../core/types'

const STORAGE_KEY = 'record-categorizer-state-v1'

function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      return JSON.parse(raw) as AppState
    }
  } catch {
    // Corrupt storage falls back to seed data.
  }
  return buildSeedState()
}

const state = reactive<AppState>(loadState())

watch(
  state,
  () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // Storage may be unavailable in private mode; the session still works.
    }
  },
  { deep: true }
)

function commit(plan: Plan): BatchEntry {
  const batch: BatchEntry = {
    id: uid('bat'),
    type: plan.type,
    label: plan.label,
    createdAt: new Date().toISOString(),
    undone: false,
    effects: plan.effects,
    affectedCount: plan.affectedRecordIds.length
  }
  for (const effect of plan.effects) {
    applyEffect(state, effect)
  }
  for (const effect of plan.effects) {
    if (effect.action === 'conflict-add' && effect.conflictId) {
      const conflict = state.conflicts.find((item) => item.id === effect.conflictId)
      if (conflict) {
        conflict.batchId = batch.id
      }
    }
  }
  state.batches.unshift(batch)
  return batch
}

function undoLatest(): BatchEntry | undefined {
  const target = state.batches.find((batch) => !batch.undone)
  if (!target) {
    return undefined
  }
  for (const effect of [...target.effects].reverse()) {
    undoEffect(state, effect)
  }
  target.undone = true
  return target
}

function undoBatch(batchId: string): BatchEntry | undefined {
  const index = state.batches.findIndex((batch) => batch.id === batchId && !batch.undone)
  if (index < 0) {
    return undefined
  }
  const newerOpen = state.batches.slice(0, index).some((batch) => !batch.undone)
  if (newerOpen) {
    return undefined
  }
  const target = state.batches[index]
  for (const effect of [...target.effects].reverse()) {
    undoEffect(state, effect)
  }
  target.undone = true
  return target
}

function resetAll(): void {
  const fresh = buildSeedState()
  state.records = fresh.records
  state.categories = fresh.categories
  state.rules = fresh.rules
  state.assignments = []
  state.exclusions = []
  state.conflicts = []
  state.batches = []
}

export function useStore() {
  return {
    state,
    plans: {
      ruleRun: (ruleId: string) => buildRuleRunPlan(state, ruleId),
      manualAssign: (recordIds: string[], categoryId: string) =>
        buildManualAssignPlan(state, recordIds, categoryId),
      manualRemove: (recordIds: string[], categoryId?: string) =>
        buildManualRemovePlan(state, recordIds, categoryId),
      exclude: (pairs: Array<{ recordId: string; categoryId: string; reason: string }>) =>
        buildExcludePlan(state, pairs),
      unexclude: (exclusionIds: string[]) => buildUnexcludePlan(state, exclusionIds),
      resolveConflict: (conflictId: string, resolvedCategoryId: string) =>
        buildConflictResolvePlan(state, conflictId, resolvedCategoryId),
      deleteRule: (ruleId: string) => buildDeleteRulePlan(state, ruleId),
      deleteCategory: (categoryId: string) => buildDeleteCategoryPlan(state, categoryId)
    },
    commit,
    undoLatest,
    undoBatch,
    resetAll,
    stats: computed(() => ({
      recordCount: state.records.length,
      assignedCount: new Set(state.assignments.map((item) => item.recordId)).size,
      exclusionCount: state.exclusions.length,
      pendingConflictCount: state.conflicts.filter((item) => item.status === 'pending').length,
      openBatchCount: state.batches.filter((item) => !item.undone).length
    }))
  }
}
