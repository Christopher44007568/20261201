import type {
  CandidateGroup,
  CandidateKind,
  FieldConflict,
  NormalizeResult,
  SampleRow,
  VariantKind,
} from './types'

export interface IndexedRow {
  row: SampleRow
  norm: NormalizeResult
}

export type BucketMap = Map<string, IndexedRow[]>

export function bucketByKey(indexed: IndexedRow[]): BucketMap {
  const byKey: BucketMap = new Map()
  for (const item of indexed) {
    const list = byKey.get(item.norm.canonicalKey)
    if (list) list.push(item)
    else byKey.set(item.norm.canonicalKey, [item])
  }
  return byKey
}

/**
 * 候选合并图：规范键相同的行构成一个连通分量（候选合并组），
 * 再依据业务字段一致性分类为 有效变体 / 真正重复 / 误报。
 */
export function classifyBuckets(byKey: BucketMap): CandidateGroup[] {
  const groups: CandidateGroup[] = []
  let seq = 0
  for (const [canonicalKey, members] of byKey) {
    if (members.length < 2) continue
    groups.push(classifyGroup(`G${++seq}`, canonicalKey, members))
  }
  return groups
}

export function classifyGroup(
  id: string,
  canonicalKey: string,
  members: IndexedRow[],
): CandidateGroup {
  const variantKinds = detectVariantKinds(members)
  const conflicts = detectConflicts(members)
  return {
    id,
    canonicalKey,
    kind: classify(members, variantKinds, conflicts),
    memberUids: members.map((m) => m.row.uid),
    variantKinds,
    conflicts,
  }
}

export function buildCandidateGraph(indexed: IndexedRow[]): CandidateGroup[] {
  return classifyBuckets(bucketByKey(indexed))
}

function detectVariantKinds(members: IndexedRow[]): VariantKind[] {
  const kinds = new Set<VariantKind>()
  const raws = new Set(members.map((m) => m.row.rawId))
  if (raws.size === 1) kinds.add('exact')
  for (const m of members) {
    for (const step of m.norm.appliedSteps) {
      if (step === 'case') kinds.add('case')
      else if (step === 'separator') kinds.add('separator')
      else if (step === 'pad') kinds.add('padding')
      else if (step === 'alias') kinds.add('alias')
    }
  }
  return [...kinds]
}

function detectConflicts(members: IndexedRow[]): FieldConflict[] {
  const fieldNames = new Set<string>()
  for (const m of members) {
    for (const name of Object.keys(m.row.fields)) fieldNames.add(name)
  }
  const conflicts: FieldConflict[] = []
  for (const field of fieldNames) {
    const values = new Map<string, number[]>()
    for (const m of members) {
      const v = m.row.fields[field] ?? ''
      const list = values.get(v)
      if (list) list.push(m.row.uid)
      else values.set(v, [m.row.uid])
    }
    if (values.size > 1) {
      conflicts.push({ field, values: Object.fromEntries(values) })
    }
  }
  return conflicts
}

function classify(
  members: IndexedRow[],
  variantKinds: VariantKind[],
  conflicts: FieldConflict[],
): CandidateKind {
  if (conflicts.length > 0) return 'false-positive'
  const raws = new Set(members.map((m) => m.row.rawId))
  if (raws.size === 1) return 'true-duplicate'
  if (variantKinds.length === 0) return 'true-duplicate'
  return 'valid-variant'
}
