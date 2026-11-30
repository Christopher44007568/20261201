import type { EvidenceKind, ImportedEvidenceInput } from './types'

const DATE_PATTERN = /20\d{2}\s*[-/.年]\s*\d{1,2}\s*[-/.月]\s*\d{1,2}\s*日?/

function normalizeDate(value: string): string {
  const match = value.match(DATE_PATTERN)
  if (!match) return ''
  const numbers = match[0].match(/\d+/g)
  if (!numbers || numbers.length < 3) return ''
  return `${numbers[0]}-${numbers[1].padStart(2, '0')}-${numbers[2].padStart(2, '0')}`
}

function inferKind(value: string): EvidenceKind {
  const text = value.toLowerCase()
  if (/访谈|采访|纪要|录音|interview/.test(text)) return 'interview'
  if (/附件|清单|目录|批复|合同|attachment|manifest/.test(text)) return 'attachment'
  return 'record'
}

function stripExtension(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '')
}

function inferSource(content: string, kind: EvidenceKind): string {
  const explicit = content.match(/(?:来源|出处|source)\s*[:：]\s*([^\n\r]{2,40})/i)
  if (explicit) return explicit[1].trim()
  if (kind === 'interview') return '采访材料'
  if (kind === 'attachment') return '附件清单'
  return '公开记录'
}

function parseDelimited(content: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false

  for (let index = 0; index < content.length; index += 1) {
    const char = content[index]
    const next = content[index + 1]
    if (char === '"' && quoted && next === '"') {
      field += '"'
      index += 1
    } else if (char === '"') {
      quoted = !quoted
    } else if (char === ',' && !quoted) {
      row.push(field.trim())
      field = ''
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && next === '\n') index += 1
      row.push(field.trim())
      if (row.some(Boolean)) rows.push(row)
      row = []
      field = ''
    } else {
      field += char
    }
  }
  row.push(field.trim())
  if (row.some(Boolean)) rows.push(row)
  return rows
}

function findColumn(headers: string[], candidates: string[]): number {
  return headers.findIndex((header) =>
    candidates.some((candidate) => header.toLowerCase().includes(candidate)),
  )
}

function parseCsv(file: File, content: string): ImportedEvidenceInput[] {
  const rows = parseDelimited(content.replace(/^\uFEFF/, ''))
  if (rows.length < 2) return []
  const headers = rows[0].map((item) => item.toLowerCase())
  const titleIndex = findColumn(headers, ['标题', '文件名', '附件', '名称', 'title', 'file'])
  const dateIndex = findColumn(headers, ['日期', '时间', 'date'])
  const sourceIndex = findColumn(headers, ['来源', '出处', '机构', 'source'])
  const excerptIndex = findColumn(headers, ['摘要', '说明', '内容', '备注', 'excerpt', 'note'])
  const kindIndex = findColumn(headers, ['类型', 'kind', 'type'])

  return rows
    .slice(1)
    .map((cells, index) => {
      const title = cells[titleIndex] || `附件记录 ${index + 1}`
      const rawType = kindIndex >= 0 ? cells[kindIndex] : ''
      const kind = rawType ? inferKind(rawType) : title ? inferKind(title) : 'attachment'
      const date = dateIndex >= 0 ? normalizeDate(cells[dateIndex]) : ''
      return {
        title,
        kind,
        source: sourceIndex >= 0 && cells[sourceIndex] ? cells[sourceIndex] : '附件清单',
        statedDate: date,
        excerpt:
          (excerptIndex >= 0 && cells[excerptIndex]) ||
          `由本地附件清单“${file.name}”导入，第 ${index + 2} 条记录。`,
        fileName: title || file.name,
        fileSize: file.size,
        origin: 'file' as const,
      }
    })
    .filter((item) => item.title.trim().length > 0)
}

function parseJson(file: File, content: string): ImportedEvidenceInput[] {
  const parsed: unknown = JSON.parse(content)
  const records =
    Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { evidence?: unknown }).evidence)
        ? (parsed as { evidence: unknown[] }).evidence
        : []

  return records.map((raw, index) => {
    const record =
      raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
    const title = String(
      record.title ?? record['标题'] ?? record.fileName ?? `导入记录 ${index + 1}`,
    )
    const kind = inferKind(String(record.kind ?? record['类型'] ?? title))
    return {
      title,
      kind,
      source: String(record.source ?? record['来源'] ?? '本地 JSON 记录'),
      statedDate: normalizeDate(
        String(record.statedDate ?? record.date ?? record['日期'] ?? ''),
      ),
      excerpt: String(
        record.excerpt ?? record['摘要'] ?? record.note ?? `由“${file.name}”导入。`,
      ),
      fileName: String(record.fileName ?? title ?? file.name),
      fileSize: Number(record.fileSize ?? file.size) || file.size,
      origin: 'file' as const,
    }
  })
}

function parseText(file: File, content: string): ImportedEvidenceInput[] {
  const clean = content.trim()
  const heading = clean.match(/^#{1,4}\s+(.+)$/m)?.[1]?.trim()
  const firstLine = clean.split(/\r?\n/).find((line) => line.trim())?.trim()
  const title = heading || (firstLine && firstLine.length <= 80 ? firstLine : '') || stripExtension(file.name)
  const kind = inferKind(`${file.name}\n${title}\n${clean.slice(0, 500)}`)
  const date = normalizeDate(clean.slice(0, 1200))
  const excerpt =
    clean
      .replace(/^#{1,4}\s+/gm, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 320) || `本地文件“${file.name}”未包含可预览文本。`

  return [
    {
      title,
      kind,
      source: inferSource(clean, kind),
      statedDate: date,
      excerpt,
      fileName: file.name,
      fileSize: file.size,
      origin: 'file',
    },
  ]
}

export async function parseLocalFiles(files: File[]): Promise<ImportedEvidenceInput[]> {
  const imported: ImportedEvidenceInput[] = []
  for (const file of files) {
    const extension = file.name.split('.').pop()?.toLowerCase()
    const content = await file.text()
    if (extension === 'csv') {
      imported.push(...parseCsv(file, content))
    } else if (extension === 'json') {
      imported.push(...parseJson(file, content))
    } else if (extension === 'txt' || extension === 'md' || extension === 'markdown') {
      imported.push(...parseText(file, content))
    }
  }
  return imported
}
