export function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

export function stripBraces(value: string): string {
  return value.replace(/[{}]/g, '').trim()
}

export function decodeLatex(value: string): string {
  let result = stripBraces(value)
  const replacements: Array<[RegExp, string]> = [
    [/\\&/g, '&'],
    [/\\%/g, '%'],
    [/\\#/g, '#'],
    [/\\_/g, '_'],
    [/\\\$/g, '$'],
    [/\\textendash\{\}/g, '–'],
    [/\\textemdash\{\}/g, '—'],
    [/---/g, '—'],
    [/--/g, '–'],
    [/~/g, ' '],
    [/\\"(?:\{a\}|a)/gi, 'ä'],
    [/\\"(?:\{o\}|o)/gi, 'ö'],
    [/\\"(?:\{u\}|u)/gi, 'ü'],
    [/\\'(?:\{a\}|a)/gi, 'á'],
    [/\\'(?:\{e\}|e)/gi, 'é'],
    [/\\'(?:\{i\}|i)/gi, 'í'],
    [/\\'(?:\\i)/g, 'í'],
    [/\\'(?:\{o\}|o)/gi, 'ó'],
    [/\\'(?:\{u\}|u)/gi, 'ú'],
    [/\\`(?:\{a\}|a)/gi, 'à'],
    [/\\`(?:\{e\}|e)/gi, 'è'],
    [/\\`(?:\{o\}|o)/gi, 'ò'],
    [/\\ss(?:\{\})?/g, 'ß'],
    [/\\[a-zA-Z]+/g, '']
  ]
  for (const [pattern, replacement] of replacements) {
    result = result.replace(pattern, replacement)
  }
  return normalizeWhitespace(result)
}

export function normalizeDoi(value: string): string {
  const trimmed = value.trim()
  const match = trimmed.match(/(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)?(10\.\d{4,9}\/[^\s;]+)$/i)
  if (!match) {
    return trimmed.replace(/^https?:\/\//i, '').replace(/\s+/g, '').replace(/[.;,]+$/, '')
  }
  return match[1].replace(/[.;,]+$/, '').toLowerCase()
}

export function isValidDoi(doi: string): boolean {
  if (!doi) return false
  return /^10\.\d{4,9}\/[^\s"<>%]+$/i.test(doi)
}

export function normalizeYear(value: string): string {
  const match = value.match(/(1[5-9]\d{2}|20\d{2}|21\d{2})/)
  return match ? match[1] : value.trim()
}

export function isValidYear(year: string): boolean {
  if (!/^\d{4}$/.test(year)) return false
  const num = Number(year)
  return num >= 1500 && num <= 2100
}

export function normalizePages(pages: string): string {
  return pages
    .replace(/[–—]/g, '-')
    .replace(/\s*-\s*/g, '-')
    .replace(/[^0-9a-zA-Z\-:,+]/g, '')
}

export function isValidPages(pages: string): boolean {
  if (!pages) return true
  const normalized = normalizePages(pages)
  return /^[0-9a-zA-Z]+(-[0-9a-zA-Z]+)?(?:[:,+][0-9a-zA-Z]+(-[0-9a-zA-Z]+)?)*$/.test(normalized)
}

export function normalizeKey(value: string): string {
  return value.trim().replace(/\s+/g, '')
}

export function normalizeTitle(value: string): string {
  return decodeLatex(value).toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ').trim()
}
