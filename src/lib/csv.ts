import type { Codebook, Dataset, ImportResult, Locale, SurveyRow } from './types'

const DELIMITERS = [',', ';', '\t', '|'] as const

export function normalizeHeader(value: string): string {
  return value
    .replace(/^\uFEFF/, '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\u3040-\u9fff]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

export function detectDelimiter(text: string): string {
  const firstRecord = text.replace(/^\uFEFF/, '').split(/\r?\n/)[0] ?? ''
  let quoted = false
  const counts = new Map<string, number>(DELIMITERS.map((delimiter) => [delimiter, 0]))

  for (let index = 0; index < firstRecord.length; index += 1) {
    const character = firstRecord[index]
    if (character === '"') {
      if (quoted && firstRecord[index + 1] === '"') index += 1
      else quoted = !quoted
      continue
    }
    if (!quoted && counts.has(character)) {
      counts.set(character, (counts.get(character) ?? 0) + 1)
    }
  }

  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ','
}

export function parseDelimited(text: string, delimiter: string): string[][] {
  const records: string[][] = []
  let record: string[] = []
  let field = ''
  let quoted = false
  const input = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n')

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index]

    if (quoted) {
      if (character === '"' && input[index + 1] === '"') {
        field += '"'
        index += 1
      } else if (character === '"') {
        quoted = false
      } else {
        field += character
      }
      continue
    }

    if (character === '"') {
      quoted = true
    } else if (character === delimiter) {
      record.push(field)
      field = ''
    } else if (character === '\n') {
      record.push(field)
      records.push(record)
      record = []
      field = ''
    } else {
      field += character
    }
  }

  if (field.length > 0 || record.length > 0) {
    record.push(field)
    records.push(record)
  }

  return records.filter((row) => row.some((cell) => cell.trim() !== ''))
}

function detectLocale(headers: string[], codebook: Codebook): Locale {
  if (headers.some((header) => /[\u3400-\u9fff]/.test(header))) return 'zh'
  const normalizedHeaders = headers.map(normalizeHeader)
  const scores: Record<Locale, number> = { zh: 0, en: 0, fr: 0 }

  for (const field of codebook.fields) {
    for (const locale of ['en', 'fr'] as const) {
      const label = normalizeHeader(field.labels[locale])
      if (normalizedHeaders.includes(label)) scores[locale] += 1
    }
  }

  const winner = (Object.entries(scores) as [Locale, number][]).sort((a, b) => b[1] - a[1])[0]
  return winner?.[0] ?? 'en'
}

function slugify(value: string): string {
  return normalizeHeader(value.replace(/\.csv$/i, '')) || 'survey'
}

export function parseSurveyCsv(fileName: string, text: string, codebook: Codebook): ImportResult {
  const delimiter = detectDelimiter(text)
  const records = parseDelimited(text, delimiter)
  if (records.length < 2) throw new Error(`${fileName} 没有可读取的数据行`)

  const headers = records[0].map((header) => header.trim())
  const aliasIndex = new Map<string, string>()
  for (const field of codebook.fields) {
    aliasIndex.set(normalizeHeader(field.key), field.key)
    aliasIndex.set(normalizeHeader(field.label), field.key)
    for (const alias of field.aliases) aliasIndex.set(normalizeHeader(alias), field.key)
  }

  const columnMap: Record<string, string> = {}
  const unknownHeaders: string[] = []
  const warnings: string[] = []
  const usedFields = new Set<string>()

  headers.forEach((header) => {
    const fieldKey = aliasIndex.get(normalizeHeader(header))
    if (!fieldKey) {
      unknownHeaders.push(header)
      return
    }
    if (usedFields.has(fieldKey)) {
      warnings.push(`字段「${header}」重复映射到 ${fieldKey}，已保留首列`)
      return
    }
    columnMap[header] = fieldKey
    usedFields.add(fieldKey)
  })

  if (usedFields.size === 0) throw new Error(`${fileName} 的表头无法与当前代码本匹配`)

  const id = `${slugify(fileName)}-${records.length}`
  const rows: SurveyRow[] = records.slice(1).map((record, rowIndex) => {
    const values: Record<string, string> = {}
    for (const field of codebook.fields) values[field.key] = ''

    headers.forEach((header, columnIndex) => {
      const fieldKey = columnMap[header]
      if (fieldKey) values[fieldKey] = (record[columnIndex] ?? '').trim()
    })

    return { id: `${id}-r${rowIndex + 1}`, values }
  })

  if (unknownHeaders.length > 0) {
    warnings.push(`${unknownHeaders.length} 个未映射表头：${unknownHeaders.join('、')}`)
  }

  return {
    dataset: {
      id,
      name: fileName.replace(/\.csv$/i, ''),
      locale: detectLocale(headers, codebook),
      delimiter,
      headers,
      columnMap,
      unknownHeaders,
      rows,
      importedAt: new Date().toISOString(),
    },
    warnings,
  }
}

export function toCsv(dataset: Dataset, codebook: Codebook): string {
  const fields = codebook.fields
  const escape = (value: string) => {
    if (/[",\n;]/.test(value)) return `"${value.replace(/"/g, '""')}"`
    return value
  }
  const header = fields.map((field) => escape(field.labels[dataset.locale] ?? field.label)).join(',')
  const body = dataset.rows.map((row) =>
    fields.map((field) => escape(row.values[field.key] ?? '')).join(','),
  )
  return [header, ...body].join('\n')
}
