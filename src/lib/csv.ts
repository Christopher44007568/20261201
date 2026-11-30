import type {
  CsvImportError,
  ImportedFileResult,
  ImportSummary,
  InstitutionRecord,
  ParsedCsv,
} from '../types'

type CanonicalField = 'name' | 'aliases' | 'address' | 'externalId' | 'source'

const HEADER_ALIASES: Record<CanonicalField, string[]> = {
  name: ['机构名称', '机构名', '单位名称', '名称', 'institution', 'organization', 'company', 'name'],
  aliases: ['别名', '曾用名', '简称', '其他名称', '别称', 'alias', 'aliases', 'aka'],
  address: ['地址', '住所', '注册地址', '通讯地址', '办公地址', 'address', 'addr', 'location'],
  externalId: [
    '外部编号',
    '统一社会信用代码',
    '信用代码',
    '登记号',
    '机构代码',
    '编号',
    'externalid',
    'external_id',
    'code',
    'id',
  ],
  source: ['来源', '数据来源', 'source'],
}

function canonicalHeader(value: string): string {
  return value.normalize('NFKC').trim().toLowerCase().replace(/[\s_-]/g, '')
}

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? ''
  const candidates = [',', '\t', ';']
  return candidates
    .map((delimiter) => ({
      delimiter,
      count: firstLine.split(delimiter).length - 1,
    }))
    .sort((left, right) => right.count - left.count)[0].delimiter
}

export function parseCsv(text: string): ParsedCsv {
  const input = text.replace(/^\uFEFF/, '')
  const delimiter = detectDelimiter(input)
  const rows: string[][] = []
  let row: string[] = []
  let value = ''
  let inQuotes = false

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index]
    const next = input[index + 1]
    if (char === '"' && inQuotes && next === '"') {
      value += '"'
      index += 1
    } else if (char === '"') {
      inQuotes = !inQuotes
    } else if (char === delimiter && !inQuotes) {
      row.push(value.trim())
      value = ''
    } else if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && next === '\n') index += 1
      row.push(value.trim())
      if (row.some((cell) => cell.length > 0)) rows.push(row)
      row = []
      value = ''
    } else {
      value += char
    }
  }

  row.push(value.trim())
  if (row.some((cell) => cell.length > 0)) rows.push(row)
  const [headers = [], ...body] = rows
  return { headers, rows: body }
}

function findColumn(headers: string[], field: CanonicalField): number {
  const candidates = HEADER_ALIASES[field].map(canonicalHeader)
  return headers.findIndex((header) => candidates.includes(canonicalHeader(header)))
}

function splitAliases(value: string): string[] {
  return Array.from(
    new Set(
      value
        .split(/[|;；、/,，／]+/)
        .map((alias) => alias.trim())
        .filter(Boolean),
    ),
  )
}

export function createRecordId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `org-${crypto.randomUUID()}`
  }
  return `org-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`
}

export interface MappedCsv {
  records: InstitutionRecord[]
  skipped: number
  columns: Partial<Record<CanonicalField, string>>
}

export function mapCsvToRecords(
  text: string,
  fileName: string,
  fallbackSource = fileName.replace(/\.csv$/i, ''),
): MappedCsv {
  const parsed = parseCsv(text)
  const columns = {
    name: findColumn(parsed.headers, 'name'),
    aliases: findColumn(parsed.headers, 'aliases'),
    address: findColumn(parsed.headers, 'address'),
    externalId: findColumn(parsed.headers, 'externalId'),
    source: findColumn(parsed.headers, 'source'),
  }
  if (columns.name < 0) {
    throw new Error(
      '未找到名称列。请使用“机构名称 / 名称 / name”等表头，或将名称放在第一列。',
    )
  }

  const importedAt = new Date().toISOString()
  let skipped = 0
  const records = parsed.rows
    .map((row): InstitutionRecord | null => {
      const name = row[columns.name]?.trim()
      if (!name) {
        skipped += 1
        return null
      }
      return {
        id: createRecordId(),
        name,
        aliases: columns.aliases >= 0 ? splitAliases(row[columns.aliases] ?? '') : [],
        address: columns.address >= 0 ? (row[columns.address] ?? '').trim() : '',
        externalId: columns.externalId >= 0 ? (row[columns.externalId] ?? '').trim() : '',
        source: columns.source >= 0 ? (row[columns.source] ?? '').trim() || fallbackSource : fallbackSource,
        importedAt,
      }
    })
    .filter((record): record is InstitutionRecord => record !== null)

  return {
    records,
    skipped,
    columns: {
      name: parsed.headers[columns.name],
      aliases: columns.aliases >= 0 ? parsed.headers[columns.aliases] : undefined,
      address: columns.address >= 0 ? parsed.headers[columns.address] : undefined,
      externalId: columns.externalId >= 0 ? parsed.headers[columns.externalId] : undefined,
      source: columns.source >= 0 ? parsed.headers[columns.source] : undefined,
    },
  }
}

export async function importCsvFiles(files: File[]): Promise<ImportSummary> {
  const imported: ImportedFileResult[] = []
  const errors: CsvImportError[] = []

  for (const file of files) {
    try {
      if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv') {
        throw new Error('仅支持 .csv 文件')
      }
      const text = await file.text()
      const mapped = mapCsvToRecords(text, file.name)
      if (mapped.records.length === 0) {
        throw new Error('未读取到有效记录，请检查名称列是否为空。')
      }
      imported.push({
        fileName: file.name,
        source: file.name.replace(/\.csv$/i, ''),
        count: mapped.records.length,
        records: mapped.records,
        warning: mapped.skipped > 0 ? `${mapped.skipped} 行因名称为空已跳过` : undefined,
      })
    } catch (error) {
      errors.push({
        fileName: file.name,
        message: error instanceof Error ? error.message : '无法读取文件',
      })
    }
  }
  return { files: imported, errors }
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`
  return value
}

export function recordsToCsv(records: InstitutionRecord[]): string {
  const headers = ['机构名称', '别名', '地址', '外部编号', '来源', '合并来源']
  const rows = records.map((record) => [
    record.name,
    record.aliases.join(' | '),
    record.address,
    record.externalId,
    record.source,
    record.mergedFrom?.join(' | ') ?? '',
  ])
  return [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\r\n')
}
