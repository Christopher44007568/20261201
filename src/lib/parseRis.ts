import type { BibEntry, EntryType } from './types'
import { parseAuthors } from './authors'
import { normalizeDoi, normalizeKey, normalizeWhitespace, normalizeYear, stripBraces } from './normalize'

const RIS_TYPE_MAP: Record<string, EntryType> = {
  JOUR: 'article',
  EJOUR: 'article',
  BOOK: 'book',
  EBOOK: 'book',
  CHAP: 'inbook',
  ECHAP: 'inbook',
  EDBOOK: 'book',
  CONF: 'inproceedings',
  CPAPER: 'inproceedings',
  THES: 'thesis',
  RPRT: 'report',
  GOVDOC: 'report',
  UNPB: 'misc',
  GEN: 'misc',
  STD: 'misc',
  MGZN: 'article',
  NEWS: 'article'
}

const TAG_PATTERN = /^([A-Z0-9]{2})\s+-\s?(.*)$/

interface RawRisRecord {
  tags: Record<string, string[]>
}

export function parseRis(input: string, sourceId: string): BibEntry[] {
  const records = tokenizeRis(input)
  return records.map((record, index) => toRisEntry(record, index, sourceId))
}

function tokenizeRis(input: string): RawRisRecord[] {
  const lines = input.replace(/\r\n?/g, '\n').split('\n')
  const records: RawRisRecord[] = []
  let current: RawRisRecord | null = null
  let lastTag = ''

  for (const line of lines) {
    const match = line.match(TAG_PATTERN)
    if (match) {
      const tag = match[1]
      const value = match[2] ?? ''
      if (tag === 'TY') {
        current = { tags: {} }
        lastTag = tag
        pushTag(current.tags, tag, value)
        continue
      }
      if (tag === 'ER') {
        if (current) records.push(current)
        current = null
        lastTag = ''
        continue
      }
      if (current) {
        pushTag(current.tags, tag, value)
        lastTag = tag
      }
    } else if (current && lastTag && line.trim()) {
      current.tags[lastTag].push('', line.trim())
      const values = current.tags[lastTag]
      const merged = values.filter(Boolean).join(' ')
      current.tags[lastTag] = [merged]
    }
  }
  if (current && Object.keys(current.tags).length > 1) {
    records.push(current)
  }
  return records
}

function pushTag(tags: Record<string, string[]>, tag: string, value: string) {
  if (!tags[tag]) tags[tag] = []
  tags[tag].push(value)
}

function first(tags: Record<string, string[]>, ...names: string[]): string {
  for (const name of names) {
    const value = tags[name]?.find((item) => item.trim())
    if (value) return value.trim()
  }
  return ''
}

function toRisEntry(record: RawRisRecord, index: number, sourceId: string): BibEntry {
  const tags = record.tags
  const risType = first(tags, 'TY')
  const authorValues = [...(tags.AU ?? []), ...(tags.A1 ?? []), ...(tags.A2 ?? [])].filter(Boolean)
  const yearRaw = first(tags, 'PY', 'Y1', 'DA')
  const year = normalizeYear(yearRaw)
  const startPage = first(tags, 'SP')
  const endPage = first(tags, 'EP')
  const pages = endPage ? `${startPage}-${endPage}` : startPage
  const key = normalizeKey(first(tags, 'ID', 'C1', 'C7')) || fallbackKey(authorValues.join('; '), year, index)

  return {
    id: `${sourceId}-r${index}`,
    key,
    type: RIS_TYPE_MAP[risType] ?? 'misc',
    authors: parseAuthors(authorValues.join(' and ')),
    year,
    title: normalizeWhitespace(first(tags, 'TI', 'T1', 'TT')),
    journal: normalizeWhitespace(first(tags, 'JO', 'JA', 'JF', 'T2')),
    volume: stripBraces(first(tags, 'VL')),
    issue: stripBraces(first(tags, 'IS', 'CP')),
    pages: normalizeWhitespace(pages),
    publisher: normalizeWhitespace(first(tags, 'PB')),
    place: normalizeWhitespace(first(tags, 'CY')),
    doi: normalizeDoi(first(tags, 'DO', 'DOI')),
    url: stripBraces(first(tags, 'UR', 'L1', 'L2')),
    abstract: normalizeWhitespace(first(tags, 'AB', 'N2')),
    language: stripBraces(first(tags, 'LA')),
    keywords: (tags.KW ?? []).flatMap((value) => value.split(/[,;]/)).map((item) => item.trim()).filter(Boolean),
    rawFields: Object.fromEntries(Object.entries(tags).map(([tag, values]) => [tag, values.join(' ')])),
    sourceId,
    sourceFormat: 'ris'
  }
}

function fallbackKey(authorRaw: string, year: string, index: number): string {
  const authors = parseAuthors(authorRaw)
  const family = authors[0]?.family || 'ref'
  const safeFamily = family.replace(/[^A-Za-z0-9\u4e00-\u9fff]/g, '')
  return `${safeFamily || 'ref'}${year || 'n.d.'}-${index + 1}`
}
