import type {
  CrossReference,
  DocId,
  GroupStatus,
  Heading,
  HeadingGroup,
  HeadingView,
} from '../types'
import { computeDisplayNumbers, sortHeadings } from './numbering'

export interface HeadingIndex {
  headingById: Map<string, Heading>
  groupByHeading: Map<string, string>
  counterpartByHeading: Map<string, string[]>
  inGroupCount: Map<string, number>
}

export function normaliseText(value: string): string {
  return value
    .toLocaleLowerCase()
    .replace(/[\s\-–—_:：,，.。!！?？'"“”‘’()[\]【】]/g, '')
    .trim()
}

export function similarity(left: string, right: string): number {
  const a = normaliseText(left)
  const b = normaliseText(right)
  if (!a && !b) return 1
  if (a === b) return 1
  if (a.includes(b) || b.includes(a)) {
    return Math.min(a.length, b.length) / Math.max(a.length, b.length)
  }

  const grams = (value: string) => {
    if (value.length < 2) return new Set([value])
    return new Set(Array.from({ length: value.length - 1 }, (_, index) => value.slice(index, index + 2)))
  }
  const leftGrams = grams(a)
  const rightGrams = grams(b)
  let overlap = 0
  leftGrams.forEach((gram) => {
    if (rightGrams.has(gram)) overlap += 1
  })
  return (2 * overlap) / (leftGrams.size + rightGrams.size || 1)
}

export function buildHeadingIndex(groups: HeadingGroup[], headings: Heading[]): HeadingIndex {
  const headingById = new Map(headings.map((heading) => [heading.id, heading]))
  const groupByHeading = new Map<string, string>()
  const counterpartByHeading = new Map<string, string[]>()
  const inGroupCount = new Map<string, number>()

  for (const group of groups) {
    for (const id of group.zh) {
      groupByHeading.set(id, group.id)
      counterpartByHeading.set(id, group.en)
      inGroupCount.set(id, group.zh.length)
    }
    for (const id of group.en) {
      groupByHeading.set(id, group.id)
      counterpartByHeading.set(id, group.zh)
      inGroupCount.set(id, group.en.length)
    }
  }

  for (const [id, groupId] of groupByHeading) {
    if (!headingById.has(id)) {
      groupByHeading.delete(id)
      counterpartByHeading.delete(id)
      inGroupCount.delete(id)
      console.warn(`Heading ${id} is missing from document but referenced by ${groupId}.`)
    }
  }

  return { headingById, groupByHeading, counterpartByHeading, inGroupCount }
}

export function getGroupStatus(group: HeadingGroup): GroupStatus {
  if (group.zh.length === 0) return 'missing-zh'
  if (group.en.length === 0) return 'missing-en'
  if (group.confidence < 90 || group.zh.length > 1 || group.en.length > 1) return 'review'
  return 'matched'
}

export function groupStatusLabel(status: GroupStatus): string {
  return {
    matched: '已对齐',
    review: '待复核',
    'missing-zh': '缺中文',
    'missing-en': '缺英文',
  }[status]
}

export function groupLabel(group: HeadingGroup, index: number): string {
  return `组 ${String(index + 1).padStart(2, '0')}`
}

export function groupIssue(group: HeadingGroup): string {
  if (group.zh.length === 0) return '该标题组缺少中文原文。'
  if (group.en.length === 0) return '英文译稿尚未提交，目录与引用会标记为待补齐。'
  if (group.zh.length > 1 || group.en.length > 1) {
    return `一对多结构：中文 ${group.zh.length} 项，英文 ${group.en.length} 项。`
  }
  if (group.confidence < 90) return '标题或正文锚点存在差异，建议人工确认。'
  return '标题层级、编号与正文位置一致。'
}

export interface PairSuggestion {
  zhId: string
  enId: string
  score: number
  reason: string
  blocked: boolean
}

export function scoreHeadingPair(
  zh: Heading,
  en: Heading,
  displayNumbers?: Map<string, string>,
  references: CrossReference[] = [],
): PairSuggestion {
  const numberA = displayNumbers?.get(zh.id) ?? displayNumberFor(zh)
  const numberB = displayNumbers?.get(en.id) ?? displayNumberFor(en)
  const titleScore = similarity(zh.title, en.title)
  const bodyScore = similarity(zh.body, en.body)
  const referenceScore = referenceSimilarity(zh.id, en.id, references, displayNumbers)
  const numberScore = normaliseText(numberA) === normaliseText(numberB) ? 1 : 0
  const levelScore = zh.level === en.level ? 1 : Math.max(0, 1 - Math.abs(zh.level - en.level) * 0.3)
  const positionScore = Math.max(0, 1 - Math.abs(zh.position - en.position) / 8)

  let score =
    titleScore * 20 +
    bodyScore * 14 +
    numberScore * 28 +
    levelScore * 18 +
    positionScore * 8 +
    referenceScore * 12
  const duplicateBody = normaliseText(zh.body) === normaliseText(en.body)
  let blocked = false
  if (duplicateBody && numberScore === 0) {
    score -= 45
    blocked = true
  }
  if (zh.level !== en.level && numberScore === 0) score -= 10

  const reason = blocked
    ? '正文相同但编号不同，拒绝模糊合并'
    : numberScore
      ? `编号一致 · 层级 ${Math.round(levelScore * 100)}%`
      : `正文锚点 ${Math.round(bodyScore * 100)}% · 引用 ${Math.round(referenceScore * 100)}% · 位置 ${Math.round(positionScore * 100)}%`

  return {
    zhId: zh.id,
    enId: en.id,
    score: Math.max(0, Math.round(score)),
    reason,
    blocked,
  }
}

function displayNumberFor(heading: Heading): string {
  return heading.numberMode === 'manual' ? heading.manualNumber : `${heading.level}`
}

function referenceSimilarity(
  zhId: string,
  enId: string,
  references: CrossReference[],
  displayNumbers?: Map<string, string>,
): number {
  if (!references.length) return 0.5
  const signature = (headingId: string) => {
    const outgoing = references
      .filter((reference) => reference.fromHeadingId === headingId)
      .map((reference) => `out:${displayNumbers?.get(reference.targetHeadingId) ?? reference.targetHeadingId}`)
    const incoming = references
      .filter((reference) => reference.targetHeadingId === headingId)
      .map((reference) => `in:${displayNumbers?.get(reference.fromHeadingId) ?? reference.fromHeadingId}`)
    return [...new Set([...outgoing, ...incoming])].sort()
  }
  const left = signature(zhId)
  const right = signature(enId)
  if (!left.length && !right.length) return 0.5
  if (!left.length || !right.length) return 0
  const rightSet = new Set(right)
  const overlap = left.filter((value) => rightSet.has(value)).length
  return (2 * overlap) / (left.length + right.length)
}

export function suggestPairings(
  headings: Heading[],
  groups: HeadingGroup[],
  references: CrossReference[] = [],
): PairSuggestion[] {
  const index = buildHeadingIndex(groups, headings)
  const displayNumbers = computeDisplayNumbers(headings)
  const zh = sortHeadings(headings.filter((heading) => heading.docId === 'zh' && !index.groupByHeading.has(heading.id)))
  const en = sortHeadings(headings.filter((heading) => heading.docId === 'en' && !index.groupByHeading.has(heading.id)))
  const suggestions = zh.flatMap((left) =>
    en.map((right) => scoreHeadingPair(left, right, displayNumbers, references)),
  )
  return suggestions
    .filter((suggestion) => !suggestion.blocked && suggestion.score >= 35)
    .sort((a, b) => b.score - a.score)
}

export function splitHeadingFromGroup(groups: HeadingGroup[], headingId: string): HeadingGroup[] {
  const source = groups.find((group) => group.zh.includes(headingId) || group.en.includes(headingId))
  if (!source) return groups

  const side: DocId = source.zh.includes(headingId) ? 'zh' : 'en'
  const updated: HeadingGroup = {
    ...source,
    zh: source.zh.filter((id) => id !== headingId),
    en: source.en.filter((id) => id !== headingId),
    confidence: 0,
    origin: 'manual',
    locked: false,
    note: '由原对齐组拆分，等待重新连接。',
  }
  const detached: HeadingGroup = {
    id: `group-split-${Date.now()}-${headingId}`,
    zh: side === 'zh' ? [headingId] : [],
    en: side === 'en' ? [headingId] : [],
    confidence: 0,
    origin: 'manual',
    locked: false,
    note: '独立标题组，可与其他组重新连接。',
  }

  const result: HeadingGroup[] = []
  for (const group of groups) {
    if (group.id !== source.id) {
      result.push(group)
      continue
    }
    if (updated.zh.length || updated.en.length) result.push(updated)
    result.push(detached)
  }
  return result
}

export function mergeGroups(groups: HeadingGroup[], groupIds: string[]): HeadingGroup[] {
  const selected = groups.filter((group) => groupIds.includes(group.id))
  if (selected.length < 2) return groups

  const anchor = selected[0]
  const merged: HeadingGroup = {
    id: anchor.id,
    zh: [...new Set(selected.flatMap((group) => group.zh))],
    en: [...new Set(selected.flatMap((group) => group.en))],
    confidence: Math.round(
      selected.reduce((total, group) => total + group.confidence, 0) / selected.length,
    ),
    origin: 'manual',
    locked: false,
    note: '已重连为一个标题组。',
  }
  const result: HeadingGroup[] = []
  for (const group of groups) {
    if (group.id === anchor.id) result.push(merged)
    else if (!groupIds.includes(group.id)) result.push(group)
  }
  return result
}

export function groupMembers(group: HeadingGroup, headings: Heading[]): HeadingView[] {
  const numbers = computeDisplayNumbers(headings)
  const ids = [...group.zh, ...group.en]
  return ids
    .map((id) => headings.find((heading) => heading.id === id))
    .filter((heading): heading is Heading => Boolean(heading))
    .map((heading) => ({
      ...heading,
      displayNumber: numbers.get(heading.id) ?? '—',
      groupId: group.id,
      counterpartIds: heading.docId === 'zh' ? group.en : group.zh,
      inGroupCount: heading.docId === 'zh' ? group.zh.length : group.en.length,
      duplicateCount: 1,
    }))
}

export function isPotentialDuplicate(heading: Heading, headings: Heading[]): boolean {
  return headings.some(
    (candidate) =>
      candidate.id !== heading.id &&
      candidate.docId === heading.docId &&
      normaliseText(candidate.title) === normaliseText(heading.title) &&
      normaliseText(candidate.body) === normaliseText(heading.body),
  )
}
