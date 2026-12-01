import type { BibEntry, CanonicalField, FieldMapping, SourceFormat } from './types'
import { parseAuthors } from './authors'
import {
  decodeLatex,
  normalizeDoi,
  normalizeKey,
  normalizeWhitespace,
  normalizeYear,
  stripBraces
} from './normalize'

export interface ParsedTable {
  headers: string[]
  rows: string[][]
}

export function detectDelimiter(line: string): string {
  const candidates = ['\t', ';', ',', '|']
  let best = ','
  let bestCount = 0
  for (const delimiter of candidates) {
    const count = splitCsvLine(line, delimiter).length
    if (count > bestCount) {
      bestCount = count
      best = delimiter
    }
  }
  return best
}

export function parseDelimitedText(input: string, delimiter: string): ParsedTable {
  const lines = input.replace(/\r\n?/g, '\n').split('\n').filter((line) => line.trim().length > 0)
  const rows = lines.map((line) => splitCsvLine(line, delimiter))
  if (rows.length === 0) return { headers: [], rows: [] }
  const width = Math.max(...rows.map((row) => row.length))
  const normalized = rows.map((row) => {
    const filled = [...row]
    while (filled.length < width) filled.push('')
    return filled
  })
  const headers = normalized[0].map((header, index) => header.trim() || `列${index + 1}`)
  return { headers, rows: normalized.slice(1) }
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = []
  let current = ''
  let inQuotes = false
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index]
    const next = line[index + 1]
    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"'
        index += 1
      } else {
        inQuotes = !inQuotes
      }
    } else if (char === delimiter && !inQuotes) {
      result.push(current)
      current = ''
    } else {
      current += char
    }
  }
  result.push(current)
  return result.map((cell) => cell.trim())
}

const HEADER_ALIASES: Array<{ field: CanonicalField; patterns: RegExp }> = [
  { field: 'key', patterns: /^(citation[_\s-]?key|cite[_\s-]?key|key|引用键|键)$/i },
  { field: 'type', patterns: /^(type|entry[_\s-]?type|reference[_\s-]?type|文献类型|类型)$/i },
  { field: 'authors', patterns: /^(authors?|author[_\s-]?names?|creators?|作者)$/i },
  { field: 'year', patterns: /^(year|pub(lication)?[_\s-]?year|date|年份|年代)$/i },
  { field: 'title', patterns: /^(title|article[_\s-]?title|work[_\s-]?title|标题|题名|篇名)$/i },
  { field: 'journal', patterns: /^(journal|source|venue|booktitle|container[_\s-]?title|期刊|来源|会议)$/i },
  { field: 'volume', patterns: /^(vol(ume)?|卷)$/i },
  { field: 'issue', patterns: /^(issue|number|期)$/i },
  { field: 'pages', patterns: /^(pages?|article[_\s-]?number|页码)$/i },
  { field: 'publisher', patterns: /^(publisher|出版社|出版者)$/i },
  { field: 'place', patterns: /^(place|address|location|出版地)$/i },
  { field: 'doi', patterns: /^(doi|digital[_\s-]?object[_\s-]?identifier)$/i },
  { field: 'url', patterns: /^(url|link|链接)$/i },
  { field: 'abstract', patterns: /^(abstract|summary|摘要)$/i },
  { field: 'language', patterns: /^(language|语言)$/i },
  { field: 'keywords', patterns: /^(keywords?|tags?|关键词)$/i }
]

export function suggestMappings(headers: string[]): FieldMapping[] {
  return headers.map((header) => ({ column: header, field: guessField(header) }))
}

export function guessField(header: string): CanonicalField | '' {
  const match = HEADER_ALIASES.find((alias) => alias.patterns.test(header.trim()))
  return match?.field ?? ''
}

export function parseTableEntries(
  table: ParsedTable,
  mappings: FieldMapping[],
  sourceId: string,
  keyTemplate: string
): BibEntry[] {
  const columnIndex = new Map<string, number>()
  table.headers.forEach((header, index) => columnIndex.set(header, index))
  const entries: BibEntry[] = []

  table.rows.forEach((row, rowIndex) => {
    const getValue = (field: CanonicalField): string => {
      const mapping = mappings.find((item) => item.field === field)
      if (!mapping) return ''
      const index = columnIndex.get(mapping.column)
      return index === undefined ? '' : row[index] ?? ''
    }
    const authorRaw = getValue('authors')
    const year = normalizeYear(getValue('year'))
    const key = normalizeKey(getValue('key')) || buildKey(keyTemplate, authorRaw, year, rowIndex)
    const typeValue = getValue('type').toLowerCase()
    entries.push({
      id: `${sourceId}-t${rowIndex}`,
      key,
      type: normalizeType(typeValue),
      authors: parseAuthors(authorRaw),
      year,
      title: decodeLatex(getValue('title')),
      journal: decodeLatex(getValue('journal')),
      volume: stripBraces(getValue('volume')),
      issue: stripBraces(getValue('issue')),
      pages: normalizeWhitespace(getValue('pages')),
      publisher: decodeLatex(getValue('publisher')),
      place: decodeLatex(getValue('place')),
      doi: normalizeDoi(getValue('doi')),
      url: stripBraces(getValue('url')),
      abstract: decodeLatex(getValue('abstract')),
      language: stripBraces(getValue('language')),
      keywords: getValue('keywords')
        .split(/[,;;，；]/)
        .map((item) => item.trim())
        .filter(Boolean),
      rawFields: Object.fromEntries(
        table.headers.map((header, index) => [header, stripBraces(row[index] ?? '')]).filter(([, value]) => value)
      ),
      sourceId,
      sourceFormat: 'table' satisfies SourceFormat
    })
  })
  return entries
}

function normalizeType(value: string): BibEntry['type'] {
  const allowed: BibEntry['type'][] = [
    'article',
    'book',
    'inbook',
    'incollection',
    'inproceedings',
    'thesis',
    'report',
    'misc',
    'other'
  ]
  if (allowed.includes(value as BibEntry['type'])) return value as BibEntry['type']
  if (/journal|article|期刊/.test(value)) return 'article'
  if (/proceeding|conference|会议/.test(value)) return 'inproceedings'
  if (/book|chapter|图书|专著/.test(value)) return 'book'
  if (/thesis|dissertation|学位/.test(value)) return 'thesis'
  if (/report|报告/.test(value)) return 'report'
  return value ? 'other' : 'misc'
}

export function buildKey(template: string, authorRaw: string, year: string, index: number): string {
  const authors = parseAuthors(authorRaw)
  const family = (authors[0]?.family || 'ref').replace(/[^A-Za-z0-9\u4e00-\u9fff]/g, '')
  const result = template
    .replace(/\{author\}/g, family || 'ref')
    .replace(/\{year\}/g, year || 'nd')
    .replace(/\{n\}/g, String(index + 1).padStart(2, '0'))
  return normalizeKey(result) || `ref${year || 'nd'}-${index + 1}`
}
