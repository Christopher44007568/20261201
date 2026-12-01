import type { Author } from './types'
import { decodeLatex, normalizeWhitespace } from './normalize'

function splitAuthorNames(raw: string): string[] {
  const parts: string[] = []
  let current = ''
  let depth = 0
  for (const char of raw) {
    if (char === '{') depth += 1
    if (char === '}') depth = Math.max(0, depth - 1)
    if ((char === ';' || char === '\n') && depth === 0) {
      if (current.trim()) parts.push(current.trim())
      current = ''
    } else if (char === ',' && depth === 0 && looksLikeNameComma(raw)) {
      if (current.trim()) parts.push(current.trim())
      current = ''
    } else if (char === '&' && depth === 0) {
      if (current.trim()) parts.push(current.trim())
      current = ''
    } else {
      current += char
    }
  }
  if (current.trim()) parts.push(current.trim())
  return parts
}

function looksLikeNameComma(raw: string): boolean {
  const segments = raw.split(' and ')
  if (segments.length > 1) return false
  return /[A-Za-z\u00C0-\u017F],\s*[A-Za-z\u00C0-\u017F]/.test(raw)
}

function splitByAnd(raw: string): string[] {
  return raw
    .split(/\s+and\s+/)
    .map((item) => item.trim())
    .filter(Boolean)
}

export function parseAuthors(rawValue: string): Author[] {
  const decoded = decodeLatex(rawValue)
  if (!decoded) return []
  const chunks = splitAuthorNames(decoded).flatMap((chunk) => splitByAnd(chunk))
  const authors: Author[] = []
  for (const chunk of chunks) {
    const author = parseSingleAuthor(chunk)
    if (author.family || author.given) authors.push(author)
  }
  return authors
}

function parseSingleAuthor(raw: string): Author {
  const clean = normalizeWhitespace(raw.replace(/[{}]/g, ''))
  if (clean.includes(',')) {
    const [family, ...givenParts] = clean.split(',').map((part) => part.trim())
    return { raw: clean, family: normalizeWhitespace(family), given: normalizeWhitespace(givenParts.join(' ')) }
  }
  const tokens = clean.split(/\s+/)
  if (tokens.length === 1) {
    return { raw: clean, family: tokens[0], given: '' }
  }
  const given = tokens.slice(0, -1).join(' ')
  const family = tokens[tokens.length - 1]
  return { raw: clean, family, given }
}

export function formatAuthor(author: Author): string {
  if (author.family && author.given) return `${author.family}, ${author.given}`
  return author.family || author.given || author.raw
}

export function formatAuthors(authors: Author[]): string {
  return authors.map(formatAuthor).join(' and ')
}

export function firstFamilyName(authors: Author[]): string {
  return authors[0]?.family ?? ''
}
