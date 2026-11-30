import { classifyGroup, type BucketMap, type IndexedRow } from './graph'
import { makeNormalizer } from './normalize'
import type {
  CandidateGroup,
  RuleConfig,
  RuleVersion,
  SampleRow,
  ScanProgress,
} from './types'

/** 单片软时间预算，留足余量确保主线程长任务 < 50ms */
const CHUNK_BUDGET_MS = 32

export interface ScanResult {
  groups: CandidateGroup[]
  indexed: IndexedRow[]
  progress: ScanProgress
}

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

/**
 * 分片扫描：归一化、分桶、分类三个阶段均按时间片切分，
 * 片间让出主线程，保证扫描期间长任务不超过 50ms。
 */
export async function scanRows(
  rows: SampleRow[],
  version: RuleVersion,
  config: RuleConfig,
  onProgress?: (p: ScanProgress) => void,
  signal?: { cancelled: boolean },
): Promise<ScanResult> {
  const normalize = makeNormalizer(version, config)
  const indexed: IndexedRow[] = new Array(rows.length)
  let maxChunkMs = 0
  let i = 0
  const report = (done: boolean) =>
    onProgress?.({ processed: i, total: rows.length, done, maxChunkMs })

  // 阶段一：归一化
  while (i < rows.length) {
    if (signal?.cancelled) return empty(rows.length, i, maxChunkMs)
    const start = performance.now()
    while (i < rows.length && performance.now() - start < CHUNK_BUDGET_MS) {
      const row = rows[i]
      indexed[i] = { row, norm: normalize(row.rawId) }
      i++
    }
    maxChunkMs = Math.max(maxChunkMs, performance.now() - start)
    report(false)
    if (i < rows.length) await yieldToMain()
  }

  // 阶段二：分桶
  const byKey: BucketMap = new Map()
  let k = 0
  while (k < indexed.length) {
    if (signal?.cancelled) return empty(rows.length, i, maxChunkMs)
    const start = performance.now()
    while (k < indexed.length && performance.now() - start < CHUNK_BUDGET_MS) {
      const item = indexed[k]
      const list = byKey.get(item.norm.canonicalKey)
      if (list) list.push(item)
      else byKey.set(item.norm.canonicalKey, [item])
      k++
    }
    maxChunkMs = Math.max(maxChunkMs, performance.now() - start)
    if (k < indexed.length) await yieldToMain()
  }

  // 阶段三：分类（逐组分片）
  const groups: CandidateGroup[] = []
  let seq = 0
  const entries = [...byKey].filter(([, members]) => members.length >= 2)
  let g = 0
  while (g < entries.length) {
    if (signal?.cancelled) return empty(rows.length, i, maxChunkMs)
    const start = performance.now()
    while (g < entries.length && performance.now() - start < CHUNK_BUDGET_MS) {
      const [key, members] = entries[g]
      groups.push(classifyGroup(`G${++seq}`, key, members))
      g++
    }
    maxChunkMs = Math.max(maxChunkMs, performance.now() - start)
    if (g < entries.length) await yieldToMain()
  }

  const progress = { processed: i, total: rows.length, done: true, maxChunkMs }
  onProgress?.(progress)
  return { groups, indexed, progress }
}

function empty(total: number, processed: number, maxChunkMs: number): ScanResult {
  return {
    groups: [],
    indexed: [],
    progress: { processed, total, done: false, maxChunkMs },
  }
}
