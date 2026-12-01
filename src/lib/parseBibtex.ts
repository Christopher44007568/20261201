import type { BibEntry, EntryType, SourceFormat } from './types'
import { parseAuthors } from './authors'
import { decodeLatex, normalizeDoi, normalizeKey, normalizeWhitespace, normalizeYear, stripBraces } from './normalize'

interface RawRecord {
  type: string
  key: string
  fields: Record<string, string>
}

const TYPE_MAP: Record<string, EntryType> = {
  article: 'article',
  book: 'book',
  booklet: 'book',
  inbook: 'inbook',
  incollection: 'incollection',
  conference: 'inproceedings',
  inproceedings: 'inproceedings',
  mastersthesis: 'thesis',
  phdthesis: 'thesis',
  thesis: 'thesis',
  techreport: 'report',
  report: 'report',
  manual: 'misc',
  misc: 'misc',
  online: 'misc',
  unpublished: 'misc',
  proceedings: 'book'
}

export function parseBibtex(input: string, sourceId: string): BibEntry[] {
  const records = tokenize(input)
  return records.map((record, index) => toEntry(record, index, sourceId))
}

function tokenize(input: string): RawRecord[] {
  const records: RawRecord[] = []
  let position = 0
  const length = input.length

  while (position < length) {
    const at = input.indexOf('@', position)
    if (at === -1) break
    let cursor = at + 1
    let entryType = ''
    while (cursor < length && /[A-Za-z]/.test(input[cursor])) {
      entryType += input[cursor]
      cursor += 1
    }
    const lowerType = entryType.toLowerCase()
    while (cursor < length && /\s/.test(input[cursor])) cursor += 1
    if (input[cursor] !== '{' && input[cursor] !== '(') {
      position = cursor
      continue
    }
    const open = input[cursor]
    const close = open === '{' ? '}' : ')'
    const block = readBalanced(input, cursor, open, close)
    if (!block) {
      position = cursor + 1
      continue
    }
    position = block.end + 1
    if (lowerType === 'comment' || lowerType === 'preamble' || lowerType === 'string') {
      continue
    }
    const record = parseBlock(lowerType, block.content)
    if (record) records.push(record)
  }
  return records
}

function readBalanced(input: string, start: number, open: string, close: string) {
  let depth = 0
  let cursor = start
  while (cursor < input.length) {
    const char = input[cursor]
    if (char === open) depth += 1
    if (char === close) {
      depth -= 1
      if (depth === 0) {
        return { content: input.slice(start + 1, cursor), end: cursor }
      }
    }
    cursor += 1
  }
  return null
}

function parseBlock(type: string, block: string): RawRecord | null {
  const comma = block.indexOf(',')
  if (comma === -1) return null
  const key = normalizeWhitespace(block.slice(0, comma))
  const fields: Record<string, string> = {}
  let cursor = comma + 1
  while (cursor < block.length) {
    while (cursor < block.length && /[\s,]/.test(block[cursor])) cursor += 1
    let name = ''
    while (cursor < block.length && /[A-Za-z0-9_:-]/.test(block[cursor])) {
      name += block[cursor]
      cursor += 1
    }
    while (cursor < block.length && /\s/.test(block[cursor])) cursor += 1
    if (block[cursor] !== '=') {
      if (cursor >= block.length) break
      cursor += 1
      continue
    }
    cursor += 1
    while (cursor < block.length && /\s/.test(block[cursor])) cursor += 1
    const valueResult = readValue(block, cursor)
    if (!valueResult) break
    fields[name.toLowerCase()] = valueResult.value
    cursor = valueResult.next
  }
  return { type, key, fields }
}

function readValue(block: string, start: number): { value: string; next: number } | null {
  const char = block[start]
  if (char === '{') {
    let depth = 0
    let cursor = start
    while (cursor < block.length) {
      if (block[cursor] === '{') depth += 1
      if (block[cursor] === '}') {
        depth -= 1
        if (depth === 0) {
          return { value: block.slice(start + 1, cursor), next: cursor + 1 }
        }
      }
      cursor += 1
    }
    return null
  }
  if (char === '"') {
    let cursor = start + 1
    let depth = 0
    while (cursor < block.length) {
      if (block[cursor] === '{') depth += 1
      if (block[cursor] === '}' && depth > 0) depth -= 1
      if (block[cursor] === '"' && depth === 0) {
        return { value: block.slice(start + 1, cursor), next: cursor + 1 }
      }
      cursor += 1
    }
    return null
  }
  let cursor = start
  while (cursor < block.length && block[cursor] !== ',' && block[cursor] !== '}') {
    cursor += 1
  }
  return { value: block.slice(start, cursor).trim(), next: cursor }
}

function toEntry(record: RawRecord, index: number, sourceId: string): BibEntry {
  const fields = record.fields
  const authorRaw = fields.author || fields.editor || ''
  const year = normalizeYear(fields.date || fields.year || '')
  const type: EntryType = TYPE_MAP[record.type] ?? 'other'
  const format: SourceFormat = 'bibtex'
  return {
    id: `${sourceId}-e${index}`,
    key: normalizeKey(record.key || fallbackKey(authorRaw, year, index)),
    type,
    authors: parseAuthors(authorRaw),
    year,
    title: decodeLatex(fields.title || fields.booktitle || ''),
    journal: decodeLatex(fields.journal || fields.booktitle || ''),
    volume: stripBraces(fields.volume || ''),
    issue: stripBraces(fields.number || fields.issue || ''),
    pages: normalizeWhitespace(fields.pages || ''),
    publisher: decodeLatex(fields.publisher || ''),
    place: decodeLatex(fields.address || ''),
    doi: normalizeDoi(fields.doi || ''),
    url: stripBraces(fields.url || ''),
    abstract: decodeLatex(fields.abstract || ''),
    language: stripBraces(fields.language || ''),
    keywords: (fields.keywords || '')
      .split(/[,;]/)
      .map((item) => item.trim())
      .filter(Boolean),
    rawFields: Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, stripBraces(value)])),
    sourceId,
    sourceFormat: format
  }
}

function fallbackKey(authorRaw: string, year: string, index: number): string {
  const authors = parseAuthors(authorRaw)
  const family = authors[0]?.family || 'ref'
  const safeFamily = family.replace(/[^A-Za-z0-9\u4e00-\u9fff]/g, '')
  return `${safeFamily || 'ref'}${year || 'n.d.'}-${index + 1}`
}
