import type { CanonicalKey } from './types'

/** 常见列名别名 -> 规范字段，用于自动预填映射 */
const ALIASES: Record<CanonicalKey, RegExp[]> = {
  sampleId: [
    /样本(号|编号|id)/i,
    /sample[\s_-]?(id|no|number|code)/i,
    /^sid$/i,
    /specimen/i,
    /编号/,
  ],
  collectedAt: [
    /采集(时间|日期)/,
    /采样(时间|日期)/,
    /collect/i,
    /sampling[\s_-]?(date|time)/i,
    /date/i,
    /时间/,
  ],
  subjectBatch: [
    /受试(者)?批次/,
    /批次/,
    /subject[\s_-]?batch/i,
    /cohort/i,
    /batch/i,
    /group/i,
  ],
  containerCapacity: [
    /(容器|管|瓶)?容量/,
    /容积/,
    /capacity/i,
    /volume/i,
    /vol/i,
  ],
}

/** 根据表头猜测映射；每列最多被一个规范字段占用 */
export function guessMapping(headers: string[]): Record<CanonicalKey, string | null> {
  const result: Record<CanonicalKey, string | null> = {
    sampleId: null,
    collectedAt: null,
    subjectBatch: null,
    containerCapacity: null,
  }
  const used = new Set<string>()
  for (const key of Object.keys(ALIASES) as CanonicalKey[]) {
    for (const re of ALIASES[key]) {
      const hit = headers.find((h) => !used.has(h) && re.test(h))
      if (hit) {
        result[key] = hit
        used.add(hit)
        break
      }
    }
  }
  return result
}
