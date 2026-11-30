/** 确定性伪随机（可复现的演示数据） */
function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface GeneratedBatch {
  fileName: string
  csv: string
}

const PREFIXES = ['BATCH', 'BAT', 'B-', 'LOT']
const SEPS = ['-', '_', '.', '/', ' ']
const SITES = ['SH', 'BJ', 'GZ', 'SZ']
const OPERATORS = ['chen', 'wang', 'li', 'zhao']

function variantOf(canonical: string, rand: () => number): string {
  let v = canonical
  const roll = rand()
  if (roll < 0.3) {
    // 大小写变体
    v = rand() < 0.5 ? v.toLowerCase() : v.replace(/[A-Z]/g, (c, i) => (i % 2 ? c.toLowerCase() : c))
  } else if (roll < 0.6) {
    // 分隔符变体
    const sep = SEPS[Math.floor(rand() * SEPS.length)]
    v = v.replace(/-/g, sep)
  } else if (roll < 0.85) {
    // 补零位数变体
    v = v.replace(/(\d{6})$/, (_, d: string) => String(parseInt(d, 10)))
  } else {
    // 批次前缀别名变体
    const alias = PREFIXES[Math.floor(rand() * PREFIXES.length)]
    v = v.replace(/^BATCH/, alias)
  }
  return v
}

/**
 * 生成多批次演示 CSV：
 * - 约 8% 的编号产生 1-3 个变体（有效变体）
 * - 约 2% 完全重复（真正重复）
 * - 少量同键不同业务字段（误报）
 * - 部分行标记为已发布
 */
export function generateBatches(totalRows: number, batchCount: number, seed = 42): GeneratedBatch[] {
  const rand = mulberry32(seed)
  const perBatch = Math.ceil(totalRows / batchCount)
  const batches: GeneratedBatch[] = []
  let serial = 1
  for (let b = 0; b < batchCount; b++) {
    const lines: string[] = ['sample_id,site,operator,conc_ng_ml,published']
    const rows = Math.min(perBatch, totalRows - b * perBatch)
    const canonicalPool: string[] = []
    for (let i = 0; i < rows; i++) {
      const site = SITES[Math.floor(rand() * SITES.length)]
      const canonical = `BATCH-${site}-${String(serial++).padStart(6, '0')}`
      canonicalPool.push(canonical)
      const published = rand() < 0.15 ? 'yes' : 'no'
      const op = OPERATORS[Math.floor(rand() * OPERATORS.length)]
      const conc = (rand() * 10).toFixed(2)
      lines.push(`${canonical},${site},${op},${conc},${published}`)
      // 变体
      if (rand() < 0.08) {
        const variants = 1 + Math.floor(rand() * 3)
        for (let k = 0; k < variants; k++) {
          const v = variantOf(canonical, rand)
          if (v !== canonical) {
            lines.push(`${v},${site},${op},${conc},no`)
          }
        }
      }
      // 真正重复
      if (rand() < 0.02) {
        lines.push(`${canonical},${site},${op},${conc},${published}`)
      }
      // 误报：编号变体相同但浓度不同
      if (rand() < 0.005) {
        const v = variantOf(canonical, rand)
        lines.push(`${v === canonical ? canonical.toLowerCase() : v},${site},${op},${(rand() * 100).toFixed(2)},no`)
      }
    }
    void canonicalPool
    batches.push({ fileName: `batch_${String(b + 1).padStart(2, '0')}.csv`, csv: lines.join('\n') })
  }
  return batches
}
