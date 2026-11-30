import type { FeedbackRecord, Rule, RuleCondition, RuleField } from './types'

function fieldValue(record: FeedbackRecord, field: RuleField): string | number | string[] {
  return record[field]
}

function splitList(value: string): string[] {
  return value
    .split(/[,，;；\s]+/)
    .map((item) => item.trim())
    .filter(Boolean)
}

export function matchCondition(record: FeedbackRecord, condition: RuleCondition): boolean {
  const raw = fieldValue(record, condition.field)
  const expected = condition.value.trim()

  switch (condition.operator) {
    case 'contains':
      return Array.isArray(raw)
        ? raw.some((tag) => tag.toLowerCase().includes(expected.toLowerCase()))
        : String(raw).toLowerCase().includes(expected.toLowerCase())
    case 'not_contains':
      return Array.isArray(raw)
        ? !raw.some((tag) => tag.toLowerCase().includes(expected.toLowerCase()))
        : !String(raw).toLowerCase().includes(expected.toLowerCase())
    case 'equals':
      return Array.isArray(raw)
        ? raw.some((tag) => tag.toLowerCase() === expected.toLowerCase())
        : String(raw).toLowerCase() === expected.toLowerCase()
    case 'in': {
      const options = splitList(expected).map((item) => item.toLowerCase())
      return Array.isArray(raw)
        ? raw.some((tag) => options.includes(tag.toLowerCase()))
        : options.includes(String(raw).toLowerCase())
    }
    case 'gt':
      return !Array.isArray(raw) && Number(raw) > Number(expected)
    case 'lt':
      return !Array.isArray(raw) && Number(raw) < Number(expected)
    default:
      return false
  }
}

export function matchRule(record: FeedbackRecord, rule: Rule): boolean {
  if (!rule.enabled || rule.conditions.length === 0) {
    return false
  }
  return rule.conditions.every((condition) => matchCondition(record, condition))
}

export function matchedRecordIds(records: FeedbackRecord[], rule: Rule): string[] {
  return records.filter((record) => matchRule(record, rule)).map((record) => record.id)
}

export function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}
