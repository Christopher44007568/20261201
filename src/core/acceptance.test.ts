import { beforeEach, describe, expect, it } from 'vitest'
import { useStore } from '../store/useStore'
import type { AppState } from './types'

function snapshot(): AppState {
  const { state } = useStore()
  return JSON.parse(JSON.stringify(state)) as AppState
}

describe('批量归类台验收', () => {
  beforeEach(() => {
    useStore().resetAll()
  })

  it('同一记录被两条规则分到不同类别时进入冲突队列', () => {
    const store = useStore()
    const { state, plans, commit } = store

    const billingRule = state.rules.find((rule) => rule.id === 'rule_billing_tags')!
    const highValueRule = state.rules.find((rule) => rule.id === 'rule_high_value')!

    // rec_008 同时带“支付”标签且金额 612 > 500，会命中两条不同分类规则。
    const firstPlan = plans.ruleRun(billingRule.id)
    expect(firstPlan.affectedRecordIds).toContain('rec_008')
    expect(firstPlan.affectedRecordIds.length).toBe(firstPlan.stats.added)
    commit(firstPlan)

    const secondPlan = plans.ruleRun(highValueRule.id)
    expect(secondPlan.stats.conflicts).toBeGreaterThan(0)
    expect(secondPlan.affectedRecordIds).toContain('rec_008')
    commit(secondPlan)

    const conflict = state.conflicts.find((item) => item.recordId === 'rec_008')
    expect(conflict).toBeDefined()
    expect(conflict?.status).toBe('pending')
    expect(conflict?.candidates.map((item) => item.categoryId).sort()).toEqual(
      ['cat_billing', 'cat_quality'].sort()
    )

    // 冲突记录在解决前不会被自动写入第二个分类。
    expect(
      state.assignments.some(
        (item) => item.recordId === 'rec_008' && item.categoryId === 'cat_quality'
      )
    ).toBe(false)
  })

  it('撤销第二批操作不会恢复第一批已移除的归类', () => {
    const store = useStore()
    const { state, plans, commit, undoLatest } = store

    // 第一批：把 rec_001 手工归入账单类。
    const first = commit(plans.manualAssign(['rec_001'], 'cat_billing'))
    expect(
      state.assignments.some(
        (item) => item.recordId === 'rec_001' && item.categoryId === 'cat_billing'
      )
    ).toBe(true)

    // 第一批之后：用户显式移除该归类。
    commit(plans.manualRemove(['rec_001'], 'cat_billing'))

    // 第二批：又把同一记录手工归入售后类。
    const second = commit(plans.manualAssign(['rec_001'], 'cat_service'))
    expect(
      state.assignments.some(
        (item) => item.recordId === 'rec_001' && item.categoryId === 'cat_service'
      )
    ).toBe(true)

    // 撤销第二批，只应移除售后类，账单类保持“已移除”状态。
    const undone = undoLatest()
    expect(undone?.id).toBe(second.id)
    expect(
      state.assignments.some(
        (item) => item.recordId === 'rec_001' && item.categoryId === 'cat_service'
      )
    ).toBe(false)
    expect(
      state.assignments.some(
        (item) => item.recordId === 'rec_001' && item.categoryId === 'cat_billing'
      )
    ).toBe(false)

    // 再撤销移除批次时，因为第一批仍处于有效状态，才会恢复账单类。
    undoLatest()
    expect(
      state.assignments.some(
        (item) => item.recordId === 'rec_001' && item.categoryId === 'cat_billing'
      )
    ).toBe(true)
    expect(first.undone).toBe(false)
  })

  it('任何归类动作都先返回受影响记录数，空计划不产生批次', () => {
    const store = useStore()
    const { plans, state } = store
    const plan = plans.manualAssign(['rec_001'], 'cat_billing')
    expect(plan.affectedRecordIds.length).toBe(1)
    expect(plan.stats.added).toBe(1)

    const duplicate = plans.manualAssign(['rec_001'], 'cat_billing')
    store.commit(plan)
    const noop = plans.manualAssign(['rec_001'], 'cat_billing')
    expect(duplicate.affectedRecordIds.length).toBe(1)
    expect(noop.affectedRecordIds.length).toBe(0)
    expect(noop.stats.alreadyAssigned).toBe(1)
    expect(state.batches).toHaveLength(1)
  })

  it('排除项会移除既有归类并阻止规则重新写入', () => {
    const store = useStore()
    const { state, plans, commit } = store
    const rule = state.rules.find((item) => item.id === 'rule_billing_tags')!

    commit(plans.ruleRun(rule.id))
    expect(
      state.assignments.some(
        (item) => item.recordId === 'rec_001' && item.categoryId === 'cat_billing'
      )
    ).toBe(true)

    commit(
      plans.exclude([
        { recordId: 'rec_001', categoryId: 'cat_billing', reason: '测试排除' }
      ])
    )
    expect(
      state.assignments.some(
        (item) => item.recordId === 'rec_001' && item.categoryId === 'cat_billing'
      )
    ).toBe(false)

    const rerun = plans.ruleRun(rule.id)
    expect(rerun.stats.excluded).toBeGreaterThan(0)
    expect(rerun.affectedRecordIds).not.toContain('rec_001')
  })

  it('只能按 LIFO 顺序撤销，且撤销后批次保留审计痕迹', () => {
    const store = useStore()
    const { state, plans, commit, undoBatch } = store
    const first = commit(plans.manualAssign(['rec_001'], 'cat_billing'))
    const second = commit(plans.manualAssign(['rec_002'], 'cat_quality'))

    expect(undoBatch(first.id)).toBeUndefined()
    expect(first.undone).toBe(false)
    expect(second.undone).toBe(false)

    expect(undoBatch(second.id)?.id).toBe(second.id)
    expect(undoBatch(first.id)?.id).toBe(first.id)
    expect(state.batches).toHaveLength(2)
    expect(state.batches.every((batch) => batch.undone)).toBe(true)
    expect(state.assignments).toHaveLength(0)
  })

  it('解决冲突后只保留选定分类，撤销冲突批次可回到待处理状态', () => {
    const store = useStore()
    const { state, plans, commit, undoLatest } = store
    commit(plans.ruleRun('rule_billing_tags'))
    commit(plans.ruleRun('rule_high_value'))

    const conflict = state.conflicts.find((item) => item.recordId === 'rec_008')!
    commit(plans.resolveConflict(conflict.id, 'cat_quality'))

    const assignments = state.assignments.filter((item) => item.recordId === 'rec_008')
    expect(assignments.map((item) => item.categoryId)).toEqual(['cat_quality'])

    undoLatest()
    const restored = state.conflicts.find((item) => item.id === conflict.id)!
    expect(restored.status).toBe('pending')
  })

  it('快照工具仅用于校验状态隔离', () => {
    const snap = snapshot()
    expect(snap.records.length).toBeGreaterThan(0)
  })
})
