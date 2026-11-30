import { describe, expect, it } from 'vitest'
import { buildCandidateGraph, type IndexedRow } from '../src/lib/graph'
import { normalizeId, DEFAULT_STEP_ORDER } from '../src/lib/normalize'
import { RULE_VERSIONS } from '../src/lib/store'
import type { SampleRow } from '../src/lib/types'

const v2 = RULE_VERSIONS.find((v) => v.id === 'v2-standard')!
const cfg = { versionId: v2.id, stepOrder: [...DEFAULT_STEP_ORDER] }

let uid = 0
function row(rawId: string, fields: Record<string, string> = {}, published = false): SampleRow {
  return { uid: ++uid, batchId: 'b1', rowIndex: uid, rawId, fields, published }
}
function idx(rows: SampleRow[]): IndexedRow[] {
  return rows.map((r) => ({ row: r, norm: normalizeId(r.rawId, v2, cfg) }))
}

describe('buildCandidateGraph', () => {
  it('识别有效变体（写法不同、字段一致）', () => {
    const groups = buildCandidateGraph(idx([
      row('BATCH-SH-000123', { site: 'SH' }),
      row('batch_sh.123', { site: 'SH' }),
    ]))
    expect(groups).toHaveLength(1)
    expect(groups[0].kind).toBe('valid-variant')
    expect(groups[0].variantKinds).toEqual(expect.arrayContaining(['case', 'separator', 'padding']))
  })
  it('识别真正重复（写法与字段完全一致）', () => {
    const groups = buildCandidateGraph(idx([
      row('BATCH-SH-000123', { site: 'SH' }),
      row('BATCH-SH-000123', { site: 'SH' }),
    ]))
    expect(groups[0].kind).toBe('true-duplicate')
  })
  it('识别误报（键相同但业务字段冲突）', () => {
    const groups = buildCandidateGraph(idx([
      row('BATCH-SH-000123', { conc: '1.5' }),
      row('batch-sh-000123', { conc: '9.9' }),
    ]))
    expect(groups[0].kind).toBe('false-positive')
    expect(groups[0].conflicts[0].field).toBe('conc')
  })
  it('单行不成组', () => {
    expect(buildCandidateGraph(idx([row('BATCH-SH-000123')]))).toHaveLength(0)
  })
})
