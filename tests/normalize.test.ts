import { describe, expect, it } from 'vitest'
import { normalizeId, DEFAULT_STEP_ORDER } from '../src/lib/normalize'
import { RULE_VERSIONS } from '../src/lib/store'
import type { RuleConfig } from '../src/lib/types'

const v2 = RULE_VERSIONS.find((v) => v.id === 'v2-standard')!
const cfg: RuleConfig = { versionId: v2.id, stepOrder: [...DEFAULT_STEP_ORDER] }

describe('normalizeId', () => {
  it('归一大小写', () => {
    expect(normalizeId('batch-sh-000123', v2, cfg).canonicalKey).toBe('BATCH-SH-000123')
  })
  it('归一分隔符', () => {
    expect(normalizeId('BATCH_SH.000123', v2, cfg).canonicalKey).toBe('BATCH-SH-000123')
  })
  it('补零位数', () => {
    expect(normalizeId('BATCH-SH-123', v2, cfg).canonicalKey).toBe('BATCH-SH-000123')
  })
  it('前缀别名', () => {
    expect(normalizeId('BAT-SH-000123', v2, cfg).canonicalKey).toBe('BATCH-SH-000123')
    expect(normalizeId('LOT-SH-000123', v2, cfg).canonicalKey).toBe('BATCH-SH-000123')
  })
  it('组合变体归一到同键', () => {
    const variants = ['batch_sh.123', 'BAT/SH/000123', 'BATCH-SH-0123', 'lot sh 000123']
    const keys = variants.map((v) => normalizeId(v, v2, cfg).canonicalKey)
    expect(new Set(keys).size).toBe(1)
    expect(keys[0]).toBe('BATCH-SH-000123')
  })
  it('记录变体成因步骤', () => {
    const r = normalizeId('bat_sh.123', v2, cfg)
    expect(r.appliedSteps).toContain('alias')
    expect(r.appliedSteps).toContain('case')
    expect(r.appliedSteps).toContain('separator')
    expect(r.appliedSteps).toContain('pad')
  })
  it('规则版本差异产生不同键', () => {
    const v3 = RULE_VERSIONS.find((v) => v.id === 'v3-strict')!
    const k2 = normalizeId('BATCH-SH-123', v2, cfg).canonicalKey
    const k3 = normalizeId('BATCH-SH-123', v3, { ...cfg, versionId: v3.id }).canonicalKey
    expect(k2).not.toBe(k3)
    expect(k3).toBe('BATCHSH00000123')
  })
})
