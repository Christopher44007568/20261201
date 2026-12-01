import type { Heading, HeadingView } from '../types'

export function sortHeadings(headings: Heading[]): Heading[] {
  return [...headings].sort((a, b) => a.position - b.position)
}

export function computeDisplayNumbers(headings: Heading[]): Map<string, string> {
  const numbers = new Map<string, string>()
  for (const docId of ['zh', 'en'] as const) {
    const counters = [0, 0, 0, 0]
    const stack: Heading[] = []
    const siblingOrdinals = new Map<string, number>()

    for (const heading of sortHeadings(headings.filter((item) => item.docId === docId))) {
      while (stack.length && stack[stack.length - 1].level >= heading.level) stack.pop()
      const parent = stack[stack.length - 1]
      const siblingKey = `${parent?.id ?? 'root'}:${heading.level}`
      const siblingOrdinal = (siblingOrdinals.get(siblingKey) ?? 0) + 1
      siblingOrdinals.set(siblingKey, siblingOrdinal)

      const depth = heading.level - 1
      counters[depth] += 1
      for (let index = depth + 1; index < counters.length; index += 1) {
        counters[index] = 0
      }

      const generated = counters.slice(0, depth + 1).join('.')
      const parentNumber = parent ? numbers.get(parent.id) ?? '' : ''
      if (heading.numberMode === 'manual') {
        numbers.set(heading.id, heading.manualNumber.trim() || '—')
      } else if (heading.numberMode === 'auto') {
        numbers.set(
          heading.id,
          parentNumber && /^\d+(?:\.\d+)*$/.test(parentNumber)
            ? `${parentNumber}.${siblingOrdinal}`
            : generated,
        )
      } else {
        numbers.set(heading.id, '—')
      }
      stack.push(heading)
    }
  }

  return numbers
}

export function groupHeadingsByDocument(headings: Heading[]): Record<'zh' | 'en', Heading[]> {
  return {
    zh: sortHeadings(headings.filter((heading) => heading.docId === 'zh')),
    en: sortHeadings(headings.filter((heading) => heading.docId === 'en')),
  }
}

export function toHeadingViews(
  headings: Heading[],
  groupByHeading: Map<string, string>,
  counterpartByHeading: Map<string, string[]>,
  inGroupCount: Map<string, number>,
): HeadingView[] {
  const numbers = computeDisplayNumbers(headings)
  return sortHeadings(headings).map((heading) => ({
    ...heading,
    displayNumber: numbers.get(heading.id) ?? '—',
    groupId: groupByHeading.get(heading.id) ?? null,
    counterpartIds: counterpartByHeading.get(heading.id) ?? [],
    inGroupCount: inGroupCount.get(heading.id) ?? 1,
    duplicateCount: 1,
  }))
}
