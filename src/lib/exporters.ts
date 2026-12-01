import type { BibEntry, CanonicalField } from './types'
import { formatAuthors } from './authors'
import { normalizeDoi, normalizePages } from './normalize'

function escapeBibValue(value: string): string {
  return value.replace(/[{}]/g, '').trim()
}

const TYPE_TO_BIB: Record<BibEntry['type'], string> = {
  article: 'article',
  book: 'book',
  inbook: 'inbook',
  incollection: 'incollection',
  inproceedings: 'inproceedings',
  thesis: 'phdthesis',
  report: 'techreport',
  misc: 'misc',
  other: 'misc'
}

export function toBibtex(entries: BibEntry[]): string {
  return entries
    .map((entry) => {
      const lines: string[] = [`@${TYPE_TO_BIB[entry.type]}{${entry.key},`]
      const fields: Array<[string, string]> = [
        ['author', formatAuthors(entry.authors)],
        ['title', entry.title],
        ['year', entry.year],
        ['journal', entry.journal],
        ['volume', entry.volume],
        ['number', entry.issue],
        ['pages', normalizePages(entry.pages)],
        ['publisher', entry.publisher],
        ['address', entry.place],
        ['doi', normalizeDoi(entry.doi)],
        ['url', entry.url],
        ['language', entry.language],
        ['keywords', entry.keywords.join(', ')]
      ]
      for (const [name, value] of fields) {
        if (value) lines.push(`  ${name} = {${escapeBibValue(value)}},`)
      }
      lines.push('}')
      return lines.join('\n')
    })
    .join('\n\n')
}

function csvCell(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`
  return value
}

const COLUMNS: Array<{ field: CanonicalField; header: string; get: (entry: BibEntry) => string }> = [
  { field: 'key', header: 'citation_key', get: (entry) => entry.key },
  { field: 'type', header: 'type', get: (entry) => entry.type },
  { field: 'authors', header: 'authors', get: (entry) => formatAuthors(entry.authors) },
  { field: 'year', header: 'year', get: (entry) => entry.year },
  { field: 'title', header: 'title', get: (entry) => entry.title },
  { field: 'journal', header: 'journal', get: (entry) => entry.journal },
  { field: 'volume', header: 'volume', get: (entry) => entry.volume },
  { field: 'issue', header: 'issue', get: (entry) => entry.issue },
  { field: 'pages', header: 'pages', get: (entry) => entry.pages },
  { field: 'publisher', header: 'publisher', get: (entry) => entry.publisher },
  { field: 'place', header: 'place', get: (entry) => entry.place },
  { field: 'doi', header: 'doi', get: (entry) => normalizeDoi(entry.doi) },
  { field: 'url', header: 'url', get: (entry) => entry.url },
  { field: 'language', header: 'language', get: (entry) => entry.language },
  { field: 'keywords', header: 'keywords', get: (entry) => entry.keywords.join(', ') }
]

export function toCsv(entries: BibEntry[]): string {
  const header = COLUMNS.map((column) => column.header).join(',')
  const rows = entries.map((entry) => COLUMNS.map((column) => csvCell(column.get(entry))).join(','))
  return [header, ...rows].join('\n')
}

export function downloadText(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}
