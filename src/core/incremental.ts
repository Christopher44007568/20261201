import type { DeskSnapshot, Heading, RecomputeScope } from '../types'
import { buildHeadingIndex } from './alignment'
import { computeDisplayNumbers } from './numbering'

interface StateDiff {
  changedHeadingIds: Set<string>
  changedGroupIds: Set<string>
  changedReferenceIds: Set<string>
}

export function computeRecomputeScope(
  previous: DeskSnapshot,
  next: DeskSnapshot,
  reason: string,
): RecomputeScope {
  const diff = diffState(previous, next)
  const beforeIndex = buildHeadingIndex(previous.groups, previous.headings)
  const afterIndex = buildHeadingIndex(next.groups, next.headings)
  const beforeNumbers = computeDisplayNumbers(previous.headings)
  const afterNumbers = computeDisplayNumbers(next.headings)

  for (const heading of next.headings) {
    if (beforeNumbers.get(heading.id) !== afterNumbers.get(heading.id)) {
      diff.changedHeadingIds.add(heading.id)
    }
  }

  const tocIds = new Set<string>(diff.changedHeadingIds)
  const groupIds = new Set<string>(diff.changedGroupIds)

  for (const id of diff.changedHeadingIds) {
    const beforeGroupId = beforeIndex.groupByHeading.get(id)
    const afterGroupId = afterIndex.groupByHeading.get(id)
    if (beforeGroupId) groupIds.add(beforeGroupId)
    if (afterGroupId) groupIds.add(afterGroupId)
    beforeIndex.counterpartByHeading.get(id)?.forEach((counterpart) => tocIds.add(counterpart))
    afterIndex.counterpartByHeading.get(id)?.forEach((counterpart) => tocIds.add(counterpart))
  }

  for (const groupId of groupIds) {
    const beforeGroup = previous.groups.find((group) => group.id === groupId)
    const afterGroup = next.groups.find((group) => group.id === groupId)
    ;[...(beforeGroup?.zh ?? []), ...(beforeGroup?.en ?? []), ...(afterGroup?.zh ?? []), ...(afterGroup?.en ?? [])]
      .forEach((id) => tocIds.add(id))
  }

  const refIds = new Set<string>(diff.changedReferenceIds)
  const allRefs = [...previous.references, ...next.references]
  for (const reference of allRefs) {
    const related = [
      reference.fromHeadingId,
      reference.targetHeadingId,
      beforeIndex.counterpartByHeading.get(reference.fromHeadingId)?.[0],
      beforeIndex.counterpartByHeading.get(reference.targetHeadingId)?.[0],
      afterIndex.counterpartByHeading.get(reference.fromHeadingId)?.[0],
      afterIndex.counterpartByHeading.get(reference.targetHeadingId)?.[0],
    ].filter(Boolean)
    if (related.some((id) => id && diff.changedHeadingIds.has(id))) refIds.add(reference.id)
  }

  const headingsById = new Map([...previous.headings, ...next.headings].map((heading) => [heading.id, heading]))
  const tocHeadings = [...tocIds]
    .map((id) => headingsById.get(id))
    .filter((heading): heading is Heading => Boolean(heading))
  const zhCount = tocHeadings.filter((heading) => heading.docId === 'zh').length
  const enCount = tocHeadings.filter((heading) => heading.docId === 'en').length
  const parts = [
    `左目录 ${zhCount} 项`,
    `右目录 ${enCount} 项`,
    `引用 ${refIds.size} 条`,
    `标题组 ${groupIds.size} 个`,
  ]

  return {
    reason,
    tocIds: [...tocIds],
    refIds: [...refIds],
    groupIds: [...groupIds],
    summary: parts.join(' · '),
  }
}

function diffState(previous: DeskSnapshot, next: DeskSnapshot): StateDiff {
  const changedHeadingIds = new Set<string>()
  const changedGroupIds = new Set<string>()
  const changedReferenceIds = new Set<string>()
  const beforeHeadings = new Map(previous.headings.map((heading) => [heading.id, heading]))
  const afterHeadings = new Map(next.headings.map((heading) => [heading.id, heading]))

  for (const heading of next.headings) {
    const before = beforeHeadings.get(heading.id)
    if (!before || JSON.stringify(before) !== JSON.stringify(heading)) changedHeadingIds.add(heading.id)
  }
  for (const heading of previous.headings) {
    if (!afterHeadings.has(heading.id)) changedHeadingIds.add(heading.id)
  }

  const groupSignature = (value: DeskSnapshot) =>
    new Map(value.groups.map((group) => [group.id, JSON.stringify(group)]))
  const beforeGroups = groupSignature(previous)
  const afterGroups = groupSignature(next)
  for (const group of next.groups) {
    if (beforeGroups.get(group.id) !== JSON.stringify(group)) changedGroupIds.add(group.id)
  }
  for (const group of previous.groups) {
    if (!afterGroups.has(group.id)) changedGroupIds.add(group.id)
  }

  const refSignature = (value: DeskSnapshot) =>
    new Map(value.references.map((reference) => [reference.id, JSON.stringify(reference)]))
  const beforeRefs = refSignature(previous)
  const afterRefs = refSignature(next)
  for (const reference of next.references) {
    if (beforeRefs.get(reference.id) !== JSON.stringify(reference)) changedReferenceIds.add(reference.id)
  }
  for (const reference of previous.references) {
    if (!afterRefs.has(reference.id)) changedReferenceIds.add(reference.id)
  }

  return { changedHeadingIds, changedGroupIds, changedReferenceIds }
}
