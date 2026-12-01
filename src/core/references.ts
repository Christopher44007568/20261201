import type { CrossReference, DocId, Heading, HeadingGroup, HeadingView, ReferenceView, RefStatus } from '../types'
import { buildHeadingIndex } from './alignment'
import { computeDisplayNumbers } from './numbering'

interface ReferenceArgs {
  headings: Heading[]
  groups: HeadingGroup[]
  references: CrossReference[]
}

export function buildReferenceViews({ headings, groups, references }: ReferenceArgs): ReferenceView[] {
  const index = buildHeadingIndex(groups, headings)
  const numbers = computeDisplayNumbers(headings)
  const headingById = new Map(headings.map((heading) => [heading.id, heading]))

  return references.map((reference) => {
    const source = headingById.get(reference.fromHeadingId)
    const target = headingById.get(reference.targetHeadingId)
    const sourceGroup = groups.find((group) => group.id === index.groupByHeading.get(reference.fromHeadingId))
    const targetGroup = groups.find((group) => group.id === index.groupByHeading.get(reference.targetHeadingId))
    const counterpartSourceId = otherSideId(reference.docId, sourceGroup)
    const counterpartTargetId = otherSideId(reference.docId, targetGroup)

    let status: RefStatus = 'resolved'
    let message = '引用目标与双语结构有效。'
    if (!source) {
      status = 'broken'
      message = '引用源标题已不存在。'
    } else if (!target) {
      status = 'broken'
      message = '目标标题已从正文结构中移除。'
    } else if (!targetGroup) {
      status = 'warning'
      message = '目标标题尚未加入对齐组。'
    } else if (otherSideId(reference.docId, targetGroup) === null) {
      status = 'warning'
      message = `目标组缺少${otherSideLabel(reference.docId)}对应项，译文引用可能失效。`
    } else if (!sourceGroup) {
      status = 'warning'
      message = '引用源标题尚未加入对齐组。'
    } else if (counterpartSourceId === null) {
      status = 'warning'
      message = `引用源组缺少${otherSideLabel(reference.docId)}对应项。`
    }

    return {
      ...reference,
      status,
      sourceTitle: source?.title ?? '已移除标题',
      targetTitle: target?.title ?? '已移除目标',
      targetDisplayNumber: numbers.get(reference.targetHeadingId) ?? '—',
      counterpartSourceId,
      counterpartTargetId,
      message,
    }
  })
}

function otherSideId(docId: DocId, group: HeadingGroup | undefined): string | null {
  if (!group) return null
  const side = docId === 'zh' ? group.en : group.zh
  return side[0] ?? null
}

function otherSideLabel(docId: DocId): string {
  return docId === 'zh' ? '英文' : '中文'
}

export function groupReferences(group: HeadingGroup, references: ReferenceView[]): ReferenceView[] {
  const ids = new Set([...group.zh, ...group.en])
  return references.filter(
    (reference) =>
      ids.has(reference.fromHeadingId) ||
      ids.has(reference.targetHeadingId) ||
      (reference.counterpartSourceId ? ids.has(reference.counterpartSourceId) : false) ||
      (reference.counterpartTargetId ? ids.has(reference.counterpartTargetId) : false),
  )
}

export function headingReferences(heading: HeadingView, references: ReferenceView[]): ReferenceView[] {
  return references.filter(
    (reference) =>
      reference.fromHeadingId === heading.id ||
      reference.targetHeadingId === heading.id ||
      reference.counterpartSourceId === heading.id ||
      reference.counterpartTargetId === heading.id,
  )
}
