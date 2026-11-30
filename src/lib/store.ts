import { computed, reactive } from 'vue'
import { parseCsv, toBatch } from './csv'
import { scanRows, type ScanResult } from './scan'
import type {
  CandidateGroup,
  RuleConfig,
  RuleVersion,
  SampleRow,
  ScanProgress,
  Transaction,
} from './types'
import { DEFAULT_STEP_ORDER } from './normalize'

export const RULE_VERSIONS: RuleVersion[] = [
  {
    id: 'v1-legacy',
    label: 'V1 旧版（宽松）',
    caseMode: 'upper',
    separator: '-',
    padWidth: 0,
    prefixAliases: {},
  },
  {
    id: 'v2-standard',
    label: 'V2 标准（补零+别名）',
    caseMode: 'upper',
    separator: '-',
    padWidth: 6,
    prefixAliases: { BAT: 'BATCH', 'B-': 'BATCH-', LOT: 'BATCH' },
  },
  {
    id: 'v3-strict',
    label: 'V3 严格（去分隔符）',
    caseMode: 'upper',
    separator: '',
    padWidth: 8,
    prefixAliases: { BAT: 'BATCH', 'B-': 'BATCH-', LOT: 'BATCH', SPL: 'SAMPLE' },
  },
]

export interface BatchFile {
  batchId: string
  fileName: string
  rowCount: number
  headers: string[]
}

interface State {
  rows: SampleRow[]
  batches: BatchFile[]
  fieldNames: string[]
  currentIds: Map<number, string> // uid -> 当前编号（确认合并后更新）
  groups: CandidateGroup[]
  transactions: Transaction[]
  scanning: boolean
  progress: ScanProgress | null
}

export const state = reactive<State>({
  rows: [],
  batches: [],
  fieldNames: [],
  currentIds: new Map(),
  groups: [],
  transactions: [],
  scanning: false,
  progress: null,
})

export const ruleConfig = reactive<RuleConfig>({
  versionId: 'v2-standard',
  stepOrder: [...DEFAULT_STEP_ORDER],
})

export const currentVersion = computed<RuleVersion>(
  () => RULE_VERSIONS.find((v) => v.id === ruleConfig.versionId) ?? RULE_VERSIONS[0],
)

let uidSeq = 0
let scanSignal: { cancelled: boolean } | null = null

export function resetAll() {
  state.rows = []
  state.batches = []
  state.fieldNames = []
  state.currentIds = new Map()
  state.groups = []
  state.transactions = []
  state.progress = null
  uidSeq = 0
}

/** 导入一个批次 CSV */
export function importCsv(fileName: string, text: string): { added: number; error?: string } {
  const parsed = toBatch(parseCsv(text))
  if (parsed.idColumn < 0 || parsed.records.length === 0) {
    return { added: 0, error: '未找到编号列或数据为空' }
  }
  const batchId = fileName.replace(/\.[^.]+$/, '')
  const startRowCount = state.rows.length
  for (let i = 0; i < parsed.records.length; i++) {
    const rec = parsed.records[i]
    const rawId = (rec[parsed.idColumn] ?? '').trim()
    if (!rawId) continue
    const fields: Record<string, string> = {}
    for (const col of parsed.fieldColumns) {
      fields[col.name] = (rec[col.index] ?? '').trim()
      if (!state.fieldNames.includes(col.name)) state.fieldNames.push(col.name)
    }
    const published =
      parsed.publishedColumn >= 0 &&
      /^(1|true|yes|y|是)$/i.test((rec[parsed.publishedColumn] ?? '').trim())
    state.rows.push({
      uid: ++uidSeq,
      batchId,
      rowIndex: i + 1,
      rawId,
      fields,
      published,
    })
    state.currentIds.set(uidSeq, rawId)
  }
  const added = state.rows.length - startRowCount
  state.batches.push({
    batchId,
    fileName,
    rowCount: added,
    headers: parsed.headers,
  })
  return { added }
}

/** 执行扫描（可取消）；规则版本或优先级变化后调用以重算候选 */
export async function runScan(): Promise<ScanResult | null> {
  if (scanSignal) scanSignal.cancelled = true
  const signal = { cancelled: false }
  scanSignal = signal
  state.scanning = true
  state.progress = { processed: 0, total: state.rows.length, done: false, maxChunkMs: 0 }
  try {
    const result = await scanRows(
      state.rows,
      currentVersion.value,
      { versionId: ruleConfig.versionId, stepOrder: [...ruleConfig.stepOrder] },
      (p) => {
        state.progress = { ...p }
      },
      signal,
    )
    if (signal.cancelled) return null
    state.groups = result.groups
    return result
  } finally {
    if (scanSignal === signal) {
      state.scanning = false
      scanSignal = null
    }
  }
}

export function cancelScan() {
  if (scanSignal) scanSignal.cancelled = true
}

/** 影响预览：一次合并会改写哪些行、触及哪些业务字段 */
export interface MergeImpact {
  group: CandidateGroup
  rewrites: { uid: number; batchId: string; rowIndex: number; from: string; to: string }[]
  blockedPublished: { uid: number; batchId: string; rowIndex: number; id: string }[]
  affectedFields: string[]
}

export function previewMerge(group: CandidateGroup): MergeImpact {
  const byUid = new Map(state.rows.map((r) => [r.uid, r]))
  const rewrites: MergeImpact['rewrites'] = []
  const blockedPublished: MergeImpact['blockedPublished'] = []
  const affectedFields = new Set<string>()
  for (const uid of group.memberUids) {
    const row = byUid.get(uid)
    if (!row) continue
    const current = state.currentIds.get(uid) ?? row.rawId
    if (row.published) {
      if (current !== group.canonicalKey) {
        blockedPublished.push({
          uid,
          batchId: row.batchId,
          rowIndex: row.rowIndex,
          id: current,
        })
      }
      continue
    }
    if (current !== group.canonicalKey) {
      rewrites.push({
        uid,
        batchId: row.batchId,
        rowIndex: row.rowIndex,
        from: current,
        to: group.canonicalKey,
      })
    }
    for (const f of Object.keys(row.fields)) affectedFields.add(f)
  }
  return { group, rewrites, blockedPublished, affectedFields: [...affectedFields] }
}

/**
 * 事务化批量确认：把选中的候选组一次性应用。
 * 已发布编号绝不被静默重写（跳过并记录）。
 */
export function confirmGroups(groupIds: string[]): Transaction | null {
  const targets = state.groups.filter(
    (g) => groupIds.includes(g.id) && g.kind !== 'false-positive',
  )
  if (targets.length === 0) return null
  const tx: Transaction = {
    id: `TX${Date.now()}-${state.transactions.length + 1}`,
    createdAt: Date.now(),
    ruleVersionId: ruleConfig.versionId,
    decisions: targets.map((g) => ({
      groupId: g.id,
      canonicalKey: g.canonicalKey,
      memberUids: [...g.memberUids],
      kind: g.kind,
    })),
    rewrites: [],
    skippedPublished: [],
    undone: false,
  }
  const byUid = new Map(state.rows.map((r) => [r.uid, r]))
  for (const g of targets) {
    for (const uid of g.memberUids) {
      const row = byUid.get(uid)
      if (!row) continue
      const current = state.currentIds.get(uid) ?? row.rawId
      if (row.published) {
        if (current !== g.canonicalKey) tx.skippedPublished.push(uid)
        continue
      }
      if (current !== g.canonicalKey) {
        tx.rewrites.push({ uid, from: current, to: g.canonicalKey })
        state.currentIds.set(uid, g.canonicalKey)
      }
    }
  }
  state.transactions.push(tx)
  // 已确认的组从候选中移除
  state.groups = state.groups.filter((g) => !groupIds.includes(g.id))
  return tx
}

/** 整批撤销：恢复事务内全部改写，来源行（rawId）始终保留 */
export function undoTransaction(txId: string): boolean {
  const tx = state.transactions.find((t) => t.id === txId)
  if (!tx || tx.undone) return false
  for (const rw of tx.rewrites) {
    state.currentIds.set(rw.uid, rw.from)
  }
  tx.undone = true
  // 被撤销的组重新回到候选列表
  const restored: CandidateGroup[] = tx.decisions.map((d) => {
    const existing = state.groups.find((g) => g.id === d.groupId)
    if (existing) return existing
    return {
      id: d.groupId,
      canonicalKey: d.canonicalKey,
      kind: d.kind,
      memberUids: d.memberUids,
      variantKinds: [],
      conflicts: [],
    }
  })
  state.groups = [...state.groups, ...restored.filter((r) => !state.groups.some((g) => g.id === r.id))]
  return true
}

export const stats = computed(() => ({
  totalRows: state.rows.length,
  groupCount: state.groups.length,
  validVariants: state.groups.filter((g) => g.kind === 'valid-variant').length,
  trueDuplicates: state.groups.filter((g) => g.kind === 'true-duplicate').length,
  falsePositives: state.groups.filter((g) => g.kind === 'false-positive').length,
  publishedRows: state.rows.filter((r) => r.published).length,
}))
