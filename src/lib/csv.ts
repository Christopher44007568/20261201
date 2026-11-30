/** 轻量 CSV 解析：支持引号转义、逗号/分号分隔符自动嗅探 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let field = ''
  let row: string[] = []
  let inQuotes = false
  const pushField = () => {
    row.push(field)
    field = ''
  }
  const pushRow = () => {
    pushField()
    rows.push(row)
    row = []
  }
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',' || ch === ';') {
      pushField()
    } else if (ch === '\n') {
      pushRow()
    } else if (ch === '\r') {
      // skip
    } else {
      field += ch
    }
  }
  if (field.length > 0 || row.length > 0) pushRow()
  // 去掉全空行
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

export interface ParsedBatch {
  headers: string[]
  idColumn: number
  publishedColumn: number // -1 表示无
  fieldColumns: { name: string; index: number }[]
  records: string[][]
}

export function toBatch(rows: string[][]): ParsedBatch {
  if (rows.length === 0) {
    return { headers: [], idColumn: -1, publishedColumn: -1, fieldColumns: [], records: [] }
  }
  const headers = rows[0].map((h) => h.trim())
  const lower = headers.map((h) => h.toLowerCase())
  let idColumn = lower.findIndex((h) => ['id', 'sample_id', 'sampleid', '编号', '样本编号'].includes(h))
  if (idColumn < 0) idColumn = 0
  const publishedColumn = lower.findIndex((h) =>
    ['published', '已发布', 'is_published'].includes(h),
  )
  const fieldColumns = headers
    .map((name, index) => ({ name, index }))
    .filter((c) => c.index !== idColumn && c.index !== publishedColumn)
  return { headers, idColumn, publishedColumn, fieldColumns, records: rows.slice(1) }
}
