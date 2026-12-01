import type {
  CellIssue,
  Codebook,
  Dataset,
  FieldDefinition,
  ManualDecision,
  RuleDefinition,
  RuleHit,
  RuleId,
  SkipCondition,
} from './types'

export const DEFAULT_RULES: RuleDefinition[] = [
  {
    id: 'missing',
    name: '缺失标记',
    description: '识别代码本定义的缺失值，并清空为标准化缺失。',
    risk: 'low',
    enabled: true,
    actionLabel: '清空为缺失',
  },
  {
    id: 'range',
    name: '越界数值',
    description: '按变量单位与有效区间检查数值，建议收束到边界值。',
    risk: 'high',
    enabled: true,
    actionLabel: '收束到边界',
  },
  {
    id: 'skip',
    name: '异常跳题',
    description: '检查条件不成立但仍有答案的跳题逻辑，建议清空。',
    risk: 'high',
    enabled: true,
    actionLabel: '清空跳题答案',
  },
]

export function toFiniteNumber(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  let normalized = trimmed
    .replace(/[￥¥$€\s]/g, '')
    .replace(/(?:元|人|岁|亩|月|%|ans?|years?|mois)$/i, '')

  if (normalized.includes(',') && normalized.includes('.')) {
    const lastComma = normalized.lastIndexOf(',')
    const lastDot = normalized.lastIndexOf('.')
    normalized = lastComma > lastDot
      ? normalized.replace(/\./g, '').replace(',', '.')
      : normalized.replace(/,/g, '')
  } else if (normalized.includes(',')) {
    const parts = normalized.split(',')
    normalized = parts.length === 2 && parts[1].length <= 2
      ? normalized.replace(',', '.')
      : normalized.replace(/,/g, '')
  }

  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(normalized)) return null
  const value = Number(normalized)
  return Number.isFinite(value) ? value : null
}

export function normalizeCategory(raw: string): string {
  const normalized = raw.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
  if (['yes', 'y', 'true', '1', '是', '有', 'oui', 'vrai'].includes(normalized)) return 'yes'
  if (['no', 'n', 'false', '0', '否', '无', 'non', 'faux'].includes(normalized)) return 'no'
  return normalized
}

export function isMissingValue(raw: string, field: FieldDefinition, codebook: Codebook): boolean {
  const normalized = raw.trim().toLowerCase()
  if (!normalized) return false
  const markers = [...codebook.missingMarkers, ...(field.missingValues ?? [])]
  return markers.some((marker) => marker.trim().toLowerCase() === normalized)
}

function meetsSkipCondition(
  rowValues: Record<string, string>,
  condition: SkipCondition,
  codebook: Codebook,
): boolean {
  const sourceValue = rowValues[condition.field] ?? ''
  const sourceField = codebook.fields.find((field) => field.key === condition.field)
  if (condition.operator === 'empty') return sourceValue.trim() === ''
  if (sourceValue.trim() === '' || (sourceField && isMissingValue(sourceValue, sourceField, codebook))) {
    return false
  }

  if (condition.operator === 'equals' || condition.operator === 'not_equals') {
    const bothNumeric = toFiniteNumber(sourceValue) !== null && toFiniteNumber(String(condition.value)) !== null
    const sourceComparable = bothNumeric ? toFiniteNumber(sourceValue) : normalizeCategory(sourceValue)
    const expectedComparable = bothNumeric
      ? toFiniteNumber(String(condition.value))
      : normalizeCategory(String(condition.value))
    const equal = sourceComparable === expectedComparable
    return condition.operator === 'equals' ? equal : !equal
  }

  const sourceNumber = toFiniteNumber(sourceValue)
  const expectedNumber = toFiniteNumber(String(condition.value))
  if (sourceNumber === null || expectedNumber === null) return false
  if (condition.operator === 'gt') return sourceNumber > expectedNumber
  if (condition.operator === 'gte') return sourceNumber >= expectedNumber
  if (condition.operator === 'lt') return sourceNumber < expectedNumber
  return sourceNumber <= expectedNumber
}

function clampToRange(value: number, field: FieldDefinition): number {
  if (field.min !== undefined && value < field.min) return field.min
  if (field.max !== undefined && value > field.max) return field.max
  return value
}

export function getSuggestedValue(
  ruleId: RuleId,
  rawValue: string,
  field: FieldDefinition,
): string {
  if (ruleId === 'missing' || ruleId === 'skip') return ''
  if (ruleId === 'range') {
    const numeric = toFiniteNumber(rawValue)
    return numeric === null ? rawValue : String(clampToRange(numeric, field))
  }
  return rawValue
}

function makeHit(
  dataset: Dataset,
  rowNumber: number,
  rowId: string,
  field: FieldDefinition,
  rawValue: string,
  rule: RuleDefinition,
  priority: number,
  message: string,
  unit?: string,
): RuleHit {
  return {
    id: `${dataset.id}:${rowId}:${field.key}:${rule.id}`,
    cellKey: `${dataset.id}::${rowId}::${field.key}`,
    datasetId: dataset.id,
    fileName: dataset.name,
    rowId,
    rowNumber,
    fieldKey: field.key,
    fieldLabel: field.label,
    rawValue,
    ruleId: rule.id,
    ruleName: rule.name,
    priority,
    risk: rule.risk,
    message,
    suggestedValue: getSuggestedValue(rule.id, rawValue, field),
    actionLabel: rule.actionLabel,
  }
}

export function evaluateIssues(
  datasets: Dataset[],
  codebook: Codebook,
  rules: RuleDefinition[],
  decisions: Record<string, ManualDecision> = {},
): CellIssue[] {
  const activeRules = rules
    .filter((rule) => rule.enabled)
    .map((rule, index) => ({ ...rule, priority: index + 1 }))
  const ruleMap = new Map(activeRules.map((rule) => [rule.id, rule]))
  const issues: CellIssue[] = []

  for (const dataset of datasets) {
    for (const [rowIndex, row] of dataset.rows.entries()) {
      for (const field of codebook.fields) {
        const rawValue = row.values[field.key] ?? ''
        const hits: RuleHit[] = []
        const missingHit = ruleMap.get('missing') && isMissingValue(rawValue, field, codebook)
        const numeric = toFiniteNumber(rawValue)
        const rangeHit = ruleMap.get('range')
          && numeric !== null
          && ((field.min !== undefined && numeric < field.min)
            || (field.max !== undefined && numeric > field.max))
        const skipHit = ruleMap.get('skip')
          && field.skipWhen
          && rawValue.trim() !== ''
          && meetsSkipCondition(row.values, field.skipWhen, codebook)

        if (missingHit) {
          const missingRule = ruleMap.get('missing')!
          hits.push(makeHit(
            dataset,
            rowIndex + 1,
            row.id,
            field,
            rawValue,
            missingRule,
            missingRule.priority,
            rawValue.trim() === '' ? '必填字段为空' : `“${rawValue}”被识别为缺失标记`,
          ))
        }

        if (rangeHit) {
          const rangeRule = ruleMap.get('range')!
          const unit = field.unit ?? ''
          hits.push(makeHit(
            dataset,
            rowIndex + 1,
            row.id,
            field,
            rawValue,
            rangeRule,
            rangeRule.priority,
            `${rawValue}${unit} 超出 ${field.min ?? '−∞'}–${field.max ?? '+∞'}${unit}`,
            unit,
          ))
        }

        if (skipHit) {
          const skipRule = ruleMap.get('skip')!
          hits.push(makeHit(
            dataset,
            rowIndex + 1,
            row.id,
            field,
            rawValue,
            skipRule,
            skipRule.priority,
            `${field.skipWhen!.description}，当前仍填“${rawValue}”`,
          ))
        }

        if (hits.length === 0) continue
        hits.sort((a, b) => a.priority - b.priority)
        const cellKey = hits[0].cellKey
        if (decisions[cellKey]) continue

        const conflict = new Set(hits.map((hit) => hit.ruleId)).size > 1
        const recommended = hits[0]
        issues.push({
          key: cellKey,
          datasetId: dataset.id,
          fileName: dataset.name,
          rowId: row.id,
          rowNumber: rowIndex + 1,
          respondentId: row.values.respondent_id ?? row.id,
          village: row.values.village ?? '—',
          fieldKey: field.key,
          fieldLabel: field.label,
          rawValue,
          hits,
          conflict,
          recommendedRuleId: recommended.ruleId,
          suggestedValue: recommended.suggestedValue,
          risk: conflict ? 'high' : recommended.risk,
          unit: field.unit,
        })
      }
    }
  }

  return issues.sort((a, b) => {
    if (a.conflict !== b.conflict) return a.conflict ? -1 : 1
    if (a.risk !== b.risk) return a.risk === 'high' ? -1 : 1
    return a.fileName.localeCompare(b.fileName) || a.rowNumber - b.rowNumber
  })
}

export function setCellValue(datasets: Dataset[], issue: CellIssue, value: string): Dataset[] {
  return datasets.map((dataset) => {
    if (dataset.id !== issue.datasetId) return dataset
    return {
      ...dataset,
      rows: dataset.rows.map((row) =>
        row.id === issue.rowId
          ? { ...row, values: { ...row.values, [issue.fieldKey]: value } }
          : row,
      ),
    }
  })
}

export function countByRule(issues: CellIssue[]): Record<RuleId, number> {
  const counts: Record<RuleId, number> = { missing: 0, range: 0, skip: 0 }
  for (const issue of issues) {
    for (const ruleId of new Set(issue.hits.map((hit) => hit.ruleId))) counts[ruleId] += 1
  }
  return counts
}
