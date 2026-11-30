import { beforeEach, describe, expect, it } from 'vitest'
import {
  confirmGroups,
  importCsv,
  previewMerge,
  resetAll,
  runScan,
  state,
  undoTransaction,
} from '../src/lib/store'

const CSV = `sample_id,site,conc,published
BATCH-SH-000123,SH,1.5,no
batch_sh.123,SH,1.5,no
BATCH-SH-124,SH,2.0,yes
batch-sh-124,SH,2.0,no
BATCH-SH-000125,SH,3.0,no
batch-sh-125,SH,9.9,no
`

describe('事务确认与撤销', () => {
  beforeEach(async () => {
    resetAll()
    importCsv('b1.csv', CSV)
    await runScan()
  })

  it('扫描得到三类候选', () => {
    const kinds = state.groups.map((g) => g.kind).sort()
    expect(kinds).toEqual(['false-positive', 'valid-variant', 'valid-variant'])
  })

  it('影响预览：已发布行被保护', () => {
    const g124 = state.groups.find((g) => g.canonicalKey === 'BATCH-SH-000124')!
    const impact = previewMerge(g124)
    expect(impact.blockedPublished).toHaveLength(1)
    expect(impact.rewrites).toHaveLength(1)
  })

  it('确认合并改写未发布行，跳过已发布行', () => {
    const g124 = state.groups.find((g) => g.canonicalKey === 'BATCH-SH-000124')!
    const tx = confirmGroups([g124.id])!
    expect(tx.rewrites).toHaveLength(1)
    expect(tx.skippedPublished).toHaveLength(1)
    // 已发布行保持原值
    const publishedRow = state.rows.find((r) => r.published)!
    expect(state.currentIds.get(publishedRow.uid)).toBe('BATCH-SH-124')
    // 未发布行被改写
    const other = state.rows.find((r) => r.rawId === 'batch-sh-124')!
    expect(state.currentIds.get(other.uid)).toBe('BATCH-SH-000124')
  })

  it('误报组不可确认', () => {
    const fp = state.groups.find((g) => g.kind === 'false-positive')!
    expect(confirmGroups([fp.id])).toBeNull()
  })

  it('整批撤销恢复全部改写且来源行保留', () => {
    const ids = state.groups.filter((g) => g.kind !== 'false-positive').map((g) => g.id)
    const before = new Map(state.currentIds)
    const tx = confirmGroups(ids)!
    expect(tx.rewrites.length).toBeGreaterThan(0)
    expect(undoTransaction(tx.id)).toBe(true)
    for (const [uid, id] of before) {
      expect(state.currentIds.get(uid)).toBe(id)
    }
    // 来源行未丢失
    expect(state.rows).toHaveLength(6)
    expect(state.rows.map((r) => r.rawId)).toContain('batch_sh.123')
    // 撤销后候选组恢复
    expect(state.groups.some((g) => g.canonicalKey === 'BATCH-SH-000123')).toBe(true)
  })

  it('撤销不可重复执行', () => {
    const g = state.groups.find((g) => g.kind === 'valid-variant')!
    const tx = confirmGroups([g.id])!
    expect(undoTransaction(tx.id)).toBe(true)
    expect(undoTransaction(tx.id)).toBe(false)
  })
})
