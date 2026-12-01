import type { BibEntry, MergeGroup } from './types'
import { normalizeDoi, normalizeTitle } from './normalize'

function compact(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, '')
}

export function entryFingerprint(entry: BibEntry): string {
  const doi = normalizeDoi(entry.doi)
  if (doi) return `doi:${doi}`
  const title = normalizeTitle(entry.title)
  const firstAuthor = compact(entry.authors[0]?.family ?? '')
  const year = entry.year.trim()
  if (title && firstAuthor) return `at:${firstAuthor}|${year}|${title}`
  if (title) return `t:${title}`
  return `key:${compact(entry.key)}`
}

export function buildMergeGroups(entries: BibEntry[]): MergeGroup[] {
  const groups = new Map<string, string[]>()
  for (const entry of entries) {
    const fingerprint = entryFingerprint(entry)
    const bucket = groups.get(fingerprint)
    if (bucket) bucket.push(entry.id)
    else groups.set(fingerprint, [entry.id])
  }
  const result: MergeGroup[] = []
  let groupIndex = 0
  for (const [fingerprint, entryIds] of groups) {
    if (entryIds.length > 1) {
      groupIndex += 1
      result.push({
        id: `mg-${groupIndex}`,
        fingerprint,
        entryIds,
        primaryId: entryIds[0]
      })
    }
  }
  return result
}

export function findMergeGroupForEntry(groups: MergeGroup[], entryId: string): MergeGroup | undefined {
  return groups.find((group) => group.entryIds.includes(entryId))
}

export function mergeEntries(entries: BibEntry[], primaryId: string): BibEntry {
  const ordered = [...entries].sort((a, b) => (a.id === primaryId ? -1 : b.id === primaryId ? 1 : 0))
  const primary = ordered[0]
  const merged: BibEntry = {
    ...primary,
    authors: primary.authors.length ? primary.authors : ordered.find((item) => item.authors.length)?.authors ?? [],
    year: primary.year || ordered.find((item) => item.year)?.year || '',
    title: primary.title || ordered.find((item) => item.title)?.title || '',
    journal: primary.journal || ordered.find((item) => item.journal)?.journal || '',
    volume: primary.volume || ordered.find((item) => item.volume)?.volume || '',
    issue: primary.issue || ordered.find((item) => item.issue)?.issue || '',
    pages: primary.pages || ordered.find((item) => item.pages)?.pages || '',
    publisher: primary.publisher || ordered.find((item) => item.publisher)?.publisher || '',
    place: primary.place || ordered.find((item) => item.place)?.place || '',
    doi: primary.doi || ordered.find((item) => item.doi)?.doi || '',
    url: primary.url || ordered.find((item) => item.url)?.url || '',
    abstract: primary.abstract || ordered.find((item) => item.abstract)?.abstract || '',
    language: primary.language || ordered.find((item) => item.language)?.language || '',
    keywords: Array.from(new Set(ordered.flatMap((item) => item.keywords))),
    rawFields: Object.assign({}, ...ordered.map((item) => item.rawFields))
  }
  return merged
}
