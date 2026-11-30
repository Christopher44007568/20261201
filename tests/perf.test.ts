import { describe, expect, it } from 'vitest'
import { generateBatches } from '../src/lib/sampleData'
import { importCsv, resetAll, runScan, state, RULE_VERSIONS, ruleConfig } from '../src/lib/store'

describe('五万条编号扫描验收', () => {
  it('识别三类候选且主线程分片 < 50ms', async () => {
    resetAll()
    const batches = generateBatches(50000, 5)
    let total = 0
    for (const b of batches) total += importCsv(b.fileName, b.csv).added
    expect(total).toBeGreaterThanOrEqual(50000)

    const result = await runScan()
    expect(result).not.toBeNull()
    expect(state.progress?.done).toBe(true)
    // 主线程长任务约束
    expect(state.progress!.maxChunkMs).toBeLessThan(50)
    // 三类候选均被识别
    expect(state.groups.some((g) => g.kind === 'valid-variant')).toBe(true)
    expect(state.groups.some((g) => g.kind === 'true-duplicate')).toBe(true)
    expect(state.groups.some((g) => g.kind === 'false-positive')).toBe(true)
  }, 60000)

  it('切换规则版本后重算候选（键集合变化）', async () => {
    const keysV2 = new Set(state.groups.map((g) => g.canonicalKey))
    ruleConfig.versionId = 'v3-strict'
    await runScan()
    const keysV3 = new Set(state.groups.map((g) => g.canonicalKey))
    expect(keysV3.size).toBeGreaterThan(0)
    // V3 去分隔符且补零到 8 位，键必然不同
    expect([...keysV3].some((k) => !keysV2.has(k))).toBe(true)
    expect(RULE_VERSIONS.some((v) => v.id === 'v3-strict')).toBe(true)
    ruleConfig.versionId = 'v2-standard'
  }, 60000)
})
