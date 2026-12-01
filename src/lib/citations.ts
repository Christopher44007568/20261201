export interface CitationScan {
  keys: string[]
  uniqueKeys: Set<string>
  spans: Array<{ key: string; start: number; end: number }>
  unresolved: string[]
}

const CITE_PATTERN =
  /\\(?:parencite|textcite|autocite|citep|citet|citealp|citealt|cite|nocite)\*?(?:\[[^\]]*\])*\s*\{([^}]*)\}/g

export function scanCitations(documentText: string, knownKeys: Set<string>): CitationScan {
  const spans: Array<{ key: string; start: number; end: number }> = []
  CITE_PATTERN.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = CITE_PATTERN.exec(documentText)) !== null) {
    const body = match[1]
    const bodyStart = match.index + match[0].lastIndexOf(body)
    let offset = 0
    for (const part of body.split(',')) {
      const key = part.trim()
      if (key) {
        const keyStart = bodyStart + part.indexOf(key)
        spans.push({ key, start: keyStart, end: keyStart + key.length })
      }
      offset += part.length + 1
    }
  }
  const keys = spans.map((span) => span.key)
  const uniqueKeys = new Set(keys)
  const unresolved = [...uniqueKeys].filter((key) => !knownKeys.has(key))
  return { keys, uniqueKeys, spans, unresolved }
}

export function renameCitationKeys(documentText: string, renames: Map<string, string>): string {
  if (renames.size === 0) return documentText
  return documentText.replace(CITE_PATTERN, (whole, body: string) => {
    const updated = body
      .split(',')
      .map((item) => {
        const key = item.trim()
        const replacement = renames.get(key)
        return replacement ? item.replace(key, replacement) : item
      })
      .join(',')
    return whole.replace(body, updated)
  })
}
