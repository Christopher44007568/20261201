import { hashText } from './id'
import type {
  AuditEvent,
  CitationEntry,
  Evidence,
  EvidencePackage,
  Fact,
  FactState,
  FileManifestEntry,
  Issue,
  PackageIntegrity,
} from './types'

export interface WorkspaceAnalysis {
  issues: Issue[]
  factStates: Record<string, FactState>
  duplicateGroups: Evidence[][]
  issueCounts: Record<Issue['type'], number>
}

const MS_PER_DAY = 86_400_000

export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\s\u3000，。、“”‘’：；！？,.!?:;()[\]【】<>《》\-—_/\\]+/g, '')
    .trim()
}

export function fingerprintEvidence(
  evidence: Pick<Evidence, 'kind' | 'title' | 'source' | 'excerpt'>,
): string {
  return hashText(
    [
      evidence.kind,
      normalizeText(evidence.title),
      normalizeText(evidence.source),
      normalizeText(evidence.excerpt).slice(0, 150),
    ].join('|'),
  )
}

export function parseDay(value: string): number | null {
  if (!value) return null
  const normalized = value
    .replace(/[年/.]/g, '-')
    .replace(/月/g, '-')
    .replace(/日/g, '')
    .replace(/\s+/g, '')
  const timestamp = Date.parse(
    normalized.length === 10 ? `${normalized}T00:00:00Z` : normalized,
  )
  return Number.isNaN(timestamp) ? null : timestamp
}

export function dateGapDays(left: string, right: string): number | null {
  const leftTime = parseDay(left)
  const rightTime = parseDay(right)
  if (leftTime === null || rightTime === null) return null
  return Math.round(Math.abs(leftTime - rightTime) / MS_PER_DAY)
}

export function formatDate(value: string): string {
  if (!value) return '日期未记'
  const timestamp = parseDay(value)
  if (timestamp === null) return value
  const date = new Date(timestamp)
  return `${date.getUTCFullYear()}年${date.getUTCMonth() + 1}月${date.getUTCDate()}日`
}

export function formatShortDate(value: string): string {
  if (!value) return '未记'
  const timestamp = parseDay(value)
  if (timestamp === null) return value
  const date = new Date(timestamp)
  return `${String(date.getUTCMonth() + 1).padStart(2, '0')}.${String(
    date.getUTCDate(),
  ).padStart(2, '0')}`
}

export function buildDuplicateGroups(evidence: Evidence[]): Evidence[][] {
  const groups = new Map<string, Evidence[]>()
  for (const item of evidence) {
    const key = item.fingerprint || fingerprintEvidence(item)
    const group = groups.get(key) ?? []
    group.push(item)
    groups.set(key, group)
  }
  return [...groups.values()].filter((group) => group.length > 1)
}

export function analyzeWorkspace(
  facts: Fact[],
  evidence: Evidence[],
): WorkspaceAnalysis {
  const evidenceMap = new Map(evidence.map((item) => [item.id, item]))
  const duplicateGroups = buildDuplicateGroups(evidence)
  const duplicateIds = new Set(duplicateGroups.flat().map((item) => item.id))
  const linkedEvidenceIds = new Set(facts.flatMap((fact) => fact.evidenceIds))
  const issues: Issue[] = []
  const factStates: Record<string, FactState> = {}

  for (const fact of facts) {
    const staleEvidenceIds = fact.evidenceIds.filter((id) => !evidenceMap.has(id))
    const linkedEvidence = fact.evidenceIds
      .map((id) => evidenceMap.get(id))
      .filter((item): item is Evidence => Boolean(item))
    const conflictEvidenceIds = linkedEvidence
      .filter((item) => {
        const gap = dateGapDays(fact.eventDate, item.statedDate)
        return gap !== null && gap >= 1
      })
      .map((item) => item.id)
    const duplicateEvidenceIds = linkedEvidence
      .filter((item) => duplicateIds.has(item.id))
      .map((item) => item.id)

    let state: FactState
    if (staleEvidenceIds.length > 0) {
      state = {
        key: 'invalid',
        label: '失效',
        detail: `${staleEvidenceIds.length} 条引用已从证据表删除`,
        staleEvidenceIds,
        conflictEvidenceIds,
        duplicateEvidenceIds,
      }
    } else if (fact.evidenceIds.length === 0) {
      state = {
        key: 'missing',
        label: '缺引用',
        detail: '尚未关联任何证据',
        staleEvidenceIds: [],
        conflictEvidenceIds: [],
        duplicateEvidenceIds: [],
      }
    } else if (conflictEvidenceIds.length > 0 || duplicateEvidenceIds.length > 0) {
      state = {
        key: 'review',
        label: '待核',
        detail:
          conflictEvidenceIds.length > 0
            ? `${conflictEvidenceIds.length} 条证据日期与事实日期不一致`
            : '关联证据存在重复存档',
        staleEvidenceIds: [],
        conflictEvidenceIds,
        duplicateEvidenceIds,
      }
    } else {
      state = {
        key: 'ready',
        label: '可复审',
        detail: `${fact.evidenceIds.length} 条证据引用完整`,
        staleEvidenceIds: [],
        conflictEvidenceIds: [],
        duplicateEvidenceIds: [],
      }
    }
    factStates[fact.id] = state

    if (staleEvidenceIds.length > 0) {
      issues.push({
        id: `missing:${fact.id}`,
        type: 'missing',
        label: '缺失引用',
        title: `${fact.code} 的引用已失效`,
        detail: `事实仍保留 ${staleEvidenceIds.length} 个引用位，但证据表中已不存在。请重新关联证据或撤回该事实。`,
        factIds: [fact.id],
        evidenceIds: staleEvidenceIds,
      })
    } else if (fact.evidenceIds.length === 0) {
      issues.push({
        id: `missing:${fact.id}`,
        type: 'missing',
        label: '缺失引用',
        title: `${fact.code} 尚未关联证据`,
        detail: '该事实无法进入可复审证据包，请从证据台账中选择至少一条来源。',
        factIds: [fact.id],
        evidenceIds: [],
      })
    }

    for (const evidenceId of conflictEvidenceIds) {
      const item = evidenceMap.get(evidenceId)
      if (!item) continue
      const gap = dateGapDays(fact.eventDate, item.statedDate)
      issues.push({
        id: `timeline:${fact.id}:${item.id}`,
        type: 'timeline',
        label: '时间线冲突',
        title: `${fact.code} 与 ${item.citation} 日期相差 ${gap ?? '?'} 天`,
        detail: `事实记为 ${formatDate(fact.eventDate)}，证据记录为 ${formatDate(
          item.statedDate,
        )}。请核对口径或补充说明。`,
        factIds: [fact.id],
        evidenceIds: [item.id],
      })
    }
  }

  for (const group of duplicateGroups) {
    const citations = group.map((item) => item.citation).join('、')
    const affectedFactIds = facts
      .filter((fact) => fact.evidenceIds.some((id) => group.some((item) => item.id === id)))
      .map((fact) => fact.id)
    issues.push({
      id: `duplicate:${group.map((item) => item.id).sort().join(':')}`,
      type: 'duplicate',
      label: '重复证据',
      title: `${citations} 内容指纹相同`,
      detail: `“${group[0].title}”存在 ${group.length} 份重复存档，建议保留一份并在复审备注中说明。`,
      factIds: affectedFactIds,
      evidenceIds: group.map((item) => item.id),
    })
  }

  for (const item of evidence) {
    if (linkedEvidenceIds.has(item.id)) continue
    issues.push({
      id: `orphan:${item.id}`,
      type: 'orphan',
      label: '未关联证据',
      title: `${item.citation} 尚未挂接事实`,
      detail: `“${item.title}”已进入证据台账，但没有事实节点引用它。`,
      factIds: [],
      evidenceIds: [item.id],
    })
  }

  const issueCounts: Record<Issue['type'], number> = {
    timeline: 0,
    duplicate: 0,
    missing: 0,
    orphan: 0,
  }
  for (const issue of issues) issueCounts[issue.type] += 1

  return { issues, factStates, duplicateGroups, issueCounts }
}
