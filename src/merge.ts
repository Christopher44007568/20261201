import type {
  BatchFile,
  CanonRecord,
  CanonicalKey,
  ConflictGroup,
  FieldDiff,
  MergedRow,
  Provenance,
} from './types'
import { CANONICAL_FIELDS } from './types'

const KEYS = CANONICAL_FIELDS.map((f) => f.key) as CanonicalKey[]

/** 无分歧的样本：一条规范记录 + 全部来源 */
export interface UniqueEntry {
  values: Record<CanonicalKey, string>
  sources: Provenance[]
}

/** 把已映射的批次文件展开为规范记录，保留来源文件与原始行号 */
export function canonicalize(batches: BatchFile[]): CanonRecord[] {
  const out: CanonRecord[] = []
  for (const b of batches) {
    if (!b.mappingDone) continue
    const colIndex = new Map(b.headers.map((h, i) => [h, i]))
    b.rows.forEach((cells, rowIdx) => {
      const values = {} as Record<CanonicalKey, string>
      for (const key of KEYS) {
        const col = b.mapping[key]
        const idx = col === null ? -1 : (colIndex.get(col) ?? -1)
        values[key] = idx >= 0 ? (cells[idx] ?? '').trim() : ''
      }
      if (values.sampleId === '') return // 无样本号的行不参与归并
      out.push({
        uid: `${b.id}#${rowIdx + 1}`,
        values,
        provenance: { fileId: b.id, fileName: b.name, rowNumber: rowIdx + 1 },
      })
    })
  }
  return out
}

/** 按样本号分组：完全一致自动合并来源；存在分歧则形成冲突组 */
export function findConflicts(records: CanonRecord[]): {
  unique: UniqueEntry[]
  conflicts: ConflictGroup[]
} {
  const groups = new Map<string, CanonRecord[]>()
  for (const r of records) {
    const list = groups.get(r.values.sampleId) ?? []
    list.push(r)
    groups.set(r.values.sampleId, list)
  }
  const unique: UniqueEntry[] = []
  const conflicts: ConflictGroup[] = []
  for (const [sampleId, list] of groups) {
    const base = list[0].values
    const identical = list.every((r) => KEYS.every((k) => r.values[k] === base[k]))
    if (identical) {
      unique.push({
        values: { ...base },
        sources: list.map((r) => r.provenance),
      })
      continue
    }
    const diffs: FieldDiff[] = []
    for (const key of KEYS) {
      const rest = list.slice(1).map((r) => r.values[key])
      if (rest.some((v) => v !== base[key])) {
        const distinct = [...new Set([base[key], ...rest])]
        diffs.push({ field: key, left: base[key], right: distinct.slice(1).join(' / ') })
      }
    }
    conflicts.push({ sampleId, records: list, diffs, resolution: null })
  }
  return { unique, conflicts }
}

/** 依据消解结果生成最终归并行；未消解的冲突不会产生任何输出行 */
export function buildMergedRows(
  unique: UniqueEntry[],
  conflicts: ConflictGroup[],
): { rows: MergedRow[]; unresolved: ConflictGroup[] } {
  const rows: MergedRow[] = []
  for (const u of unique) {
    rows.push({ values: { ...u.values }, version: 1, sources: u.sources, resolvedBy: 'unique' })
  }
  const unresolved: ConflictGroup[] = []
  for (const c of conflicts) {
    const res = c.resolution
    if (!res) {
      unresolved.push(c)
      continue
    }
    const sources = c.records.map((r) => r.provenance)
    if (res.kind === 'keep-left' || res.kind === 'keep-right') {
      const pick = res.kind === 'keep-left' ? c.records[0] : c.records[c.records.length - 1]
      rows.push({ values: { ...pick.values }, version: 1, sources, resolvedBy: res.kind })
    } else if (res.kind === 'manual' && res.manualValues) {
      rows.push({ values: { ...res.manualValues }, version: 1, sources, resolvedBy: 'manual' })
    } else if (res.kind === 'new-version') {
      // 保留全部版本：每条原始记录各占一行，版本号递增
      c.records.forEach((r, i) => {
        rows.push({
          values: { ...r.values },
          version: i + 1,
          sources: [r.provenance],
          resolvedBy: 'new-version',
        })
      })
    }
  }
  rows.sort((a, b) =>
    a.values.sampleId === b.values.sampleId
      ? a.version - b.version
      : a.values.sampleId.localeCompare(b.values.sampleId, 'zh-CN'),
  )
  return { rows, unresolved }
}
