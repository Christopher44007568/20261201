import type { AppState, Conflict, ConflictCandidate, Effect, Exclusion } from './types'

function nowIso(): string {
  return new Date().toISOString()
}

export function applyEffect(state: AppState, effect: Effect): void {
  switch (effect.action) {
    case 'add-assignment': {
      const exists = state.assignments.some(
        (item) =>
          item.recordId === effect.recordId && item.categoryId === effect.categoryId
      )
      if (!exists && effect.categoryId) {
        state.assignments.push({
          recordId: effect.recordId,
          categoryId: effect.categoryId,
          origin: effect.origin ?? 'manual',
          ruleId: effect.ruleId
        })
      }
      return
    }
    case 'remove-assignment': {
      state.assignments = state.assignments.filter(
        (item) =>
          !(
            item.recordId === effect.recordId &&
            item.categoryId === effect.categoryId &&
            item.origin === effect.origin &&
            (effect.origin === 'manual' || item.ruleId === effect.ruleId)
          )
      )
      return
    }
    case 'add-exclusion': {
      if (effect.categoryId && effect.exclusionId) {
        const exclusion: Exclusion = {
          id: effect.exclusionId,
          recordId: effect.recordId,
          categoryId: effect.categoryId,
          reason: effect.reason ?? '',
          createdAt: nowIso()
        }
        state.exclusions.push(exclusion)
      }
      return
    }
    case 'remove-exclusion': {
      state.exclusions = state.exclusions.filter((item) => item.id !== effect.exclusionId)
      return
    }
    case 'conflict-add': {
      if (!effect.conflictId || !effect.categoryId) {
        return
      }
      const candidate: ConflictCandidate = {
        categoryId: effect.categoryId,
        ruleId: effect.ruleId ?? '',
        ruleName: effect.reason ?? ''
      }
      const existing = state.conflicts.find((item) => item.id === effect.conflictId)
      if (existing) {
        if (!existing.candidates.some((item) => item.ruleId === candidate.ruleId)) {
          existing.candidates.push(candidate)
        }
      } else {
        const conflict: Conflict = {
          id: effect.conflictId,
          recordId: effect.recordId,
          batchId: '',
          candidates: [candidate],
          status: 'pending',
          createdAt: nowIso()
        }
        state.conflicts.push(conflict)
      }
      return
    }
    case 'conflict-remove': {
      const conflict = state.conflicts.find((item) => item.id === effect.conflictId)
      if (!conflict) {
        return
      }
      if (effect.reason) {
        try {
          const snapshot = JSON.parse(effect.reason) as {
            remainingCategoryIds?: string[]
          }
          if (snapshot.remainingCategoryIds !== undefined) {
            conflict.candidates = conflict.candidates.filter((candidate) =>
              snapshot.remainingCategoryIds!.includes(candidate.categoryId)
            )
            if (conflict.candidates.length > 0) {
              return
            }
          }
        } catch {
          // Fall through to full removal when the snapshot cannot be parsed.
        }
      }
      state.conflicts = state.conflicts.filter((item) => item.id !== effect.conflictId)
      return
    }
    case 'conflict-resolve': {
      const conflict = state.conflicts.find((item) => item.id === effect.conflictId)
      if (conflict && effect.categoryId) {
        conflict.status = 'resolved'
        conflict.resolvedCategoryId = effect.categoryId
      }
      return
    }
  }
}

export function undoEffect(state: AppState, effect: Effect): void {
  switch (effect.action) {
    case 'add-assignment': {
      const current = state.assignments.find(
        (item) =>
          item.recordId === effect.recordId &&
          item.categoryId === effect.categoryId &&
          item.origin === effect.origin
      )
      if (current && (effect.origin === 'manual' || current.ruleId === effect.ruleId)) {
        state.assignments = state.assignments.filter((item) => item !== current)
      }
      return
    }
    case 'remove-assignment': {
      const stillGone = !state.assignments.some(
        (item) =>
          item.recordId === effect.recordId && item.categoryId === effect.categoryId
      )
      if (stillGone && effect.categoryId) {
        state.assignments.push({
          recordId: effect.recordId,
          categoryId: effect.categoryId,
          origin: effect.origin ?? 'manual',
          ruleId: effect.ruleId
        })
      }
      return
    }
    case 'add-exclusion': {
      state.exclusions = state.exclusions.filter((item) => item.id !== effect.exclusionId)
      return
    }
    case 'remove-exclusion': {
      const exists = state.exclusions.some((item) => item.id === effect.exclusionId)
      if (!exists && effect.exclusionId && effect.categoryId) {
        state.exclusions.push({
          id: effect.exclusionId,
          recordId: effect.recordId,
          categoryId: effect.categoryId,
          reason: effect.reason ?? '',
          createdAt: nowIso()
        })
      }
      return
    }
    case 'conflict-add': {
      const conflict = state.conflicts.find((item) => item.id === effect.conflictId)
      if (!conflict) {
        return
      }
      conflict.candidates = conflict.candidates.filter(
        (candidate) => candidate.ruleId !== effect.ruleId
      )
      if (conflict.candidates.length === 0) {
        state.conflicts = state.conflicts.filter((item) => item.id !== effect.conflictId)
      }
      return
    }
    case 'conflict-remove': {
      if (!effect.reason) {
        return
      }
      try {
        const snapshot = JSON.parse(effect.reason) as { conflict: Conflict }
        const index = state.conflicts.findIndex((item) => item.id === snapshot.conflict.id)
        if (index >= 0) {
          state.conflicts[index] = snapshot.conflict
        } else {
          state.conflicts.push(snapshot.conflict)
        }
      } catch {
        // Ignore corrupted snapshots.
      }
      return
    }
    case 'conflict-resolve': {
      const conflict = state.conflicts.find((item) => item.id === effect.conflictId)
      if (conflict) {
        conflict.status = 'pending'
        conflict.resolvedCategoryId = undefined
      }
      return
    }
  }
}
