import { toFiniteNumber } from './rules'
import type {
  Codebook,
  Dataset,
  FieldDefinition,
  MissingInference,
  UnitInference,
} from './types'

const UNIT_HINTS: Array<{ pattern: RegExp; unit: string }> = [
  { pattern: /land|farm|cultivat|耕地|土地|surface|superficie/i, unit: '亩' },
  { pattern: /income|revenue|revenu|收入/i, unit: '元' },
  { pattern: /age|年龄|âge|age/i, unit: '岁' },
  { pattern: /month|月|mois/i, unit: '月' },
  { pattern: /household|family|家庭|ménage|menage/i, unit: '人' },
]

function inferUnitFromField(field: FieldDefinition): string {
  if (field.inferredUnit) return field.inferredUnit
  if (field.type !== 'number') return '—'
  const searchable = `${field.key} ${field.label} ${field.labels.en} ${field.labels.fr}`
  const match = UNIT_HINTS.find((hint) => hint.pattern.test(searchable))
  if (match) return match.unit
  return '数值'
}

export function inferUnits(datasets: Dataset[], codebook: Codebook): UnitInference[] {
  return codebook.fields.map((field) => {
    const values = datasets.flatMap((dataset) =>
      dataset.rows.map((row) => row.values[field.key] ?? '').filter((value) => toFiniteNumber(value) !== null),
    )
    const inferred = inferUnitFromField(field)
    return {
      fieldKey: field.key,
      label: field.label,
      unit: field.unit ?? inferred,
      source: field.unit ? 'codebook' : 'inferred',
      confidence: field.unit ? 1 : Math.min(0.94, 0.58 + values.length * 0.025),
      sampleSize: values.length,
    }
  })
}

export function inferMissingMarkers(
  datasets: Dataset[],
  codebook: Codebook,
): MissingInference[] {
  const counts = new Map<string, { count: number; fields: Set<string> }>()
  const markers = codebook.missingMarkers
    .filter((marker) => marker.trim() !== '')
    .map((marker) => marker.trim().toLowerCase())

  for (const dataset of datasets) {
    for (const row of dataset.rows) {
      for (const field of codebook.fields) {
        const raw = (row.values[field.key] ?? '').trim()
        if (!raw || !markers.includes(raw.toLowerCase())) continue
        const existing = counts.get(raw) ?? { count: 0, fields: new Set() }
        existing.count += 1
        existing.fields.add(field.label)
        counts.set(raw, existing)
      }
    }
  }

  return [...counts.entries()]
    .map(([marker, value]) => ({
      marker,
      count: value.count,
      fields: [...value.fields],
    }))
    .sort((a, b) => b.count - a.count)
}

export function inferNumericProfile(datasets: Dataset[], field: FieldDefinition) {
  const values = datasets
    .flatMap((dataset) => dataset.rows.map((row) => row.values[field.key] ?? ''))
    .map(toFiniteNumber)
    .filter((value): value is number => value !== null)
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  return {
    count: values.length,
    minimum: sorted[0],
    maximum: sorted[sorted.length - 1],
    median: sorted[Math.floor(sorted.length / 2)],
  }
}
