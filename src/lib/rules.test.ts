import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SAMPLE_CODEBOOK } from './codebook'
import { parseSurveyCsv } from './csv'
import { evaluateIssues, DEFAULT_RULES } from './rules'
import type { AppDataSnapshot, Dataset } from './types'
import { applyBatch, cloneSnapshot } from './workbench'

function loadSample(name: string): Dataset {
  const text = readFileSync(resolve('public/samples', name), 'utf8')
  return parseSurveyCsv(name, text, SAMPLE_CODEBOOK).dataset
}

describe('CSV import across locales', () => {
  it.each([
    ['云南乡村基线_中文.csv', 'zh'],
    ['yunnan_baseline_EN.csv', 'en'],
    ['yunnan_baseline_FR.csv', 'fr'],
  ])('maps %s headers into the shared codebook', (fileName, locale) => {
    const dataset = loadSample(fileName)
    expect(dataset.locale).toBe(locale)
    expect(dataset.rows).toHaveLength(7)
    expect(Object.values(dataset.columnMap)).toContain('age')
    expect(Number(dataset.rows[0].values.household_size)).toBeGreaterThan(0)
    expect(dataset.unknownHeaders).toEqual([])
  })

  it('parses quoted values and detects French semicolon delimiters', () => {
    const dataset = loadSample('yunnan_baseline_FR.csv')
    expect(dataset.delimiter).toBe(';')
    expect(dataset.rows[0].values.land_area).toBe('7,5')
    expect(dataset.rows[0].values.water_access).toBe('oui')
  })
})

describe('survey rule evaluation', () => {
  it('keeps both missing and out-of-range hits on the same cell', () => {
    const dataset = loadSample('云南乡村基线_中文.csv')
    const issues = evaluateIssues([dataset], SAMPLE_CODEBOOK, DEFAULT_RULES)
    const conflict = issues.find(
      (issue) => issue.rowNumber === 2 && issue.fieldKey === 'land_area',
    )

    expect(conflict?.conflict).toBe(true)
    expect(conflict?.hits.map((hit) => hit.ruleId)).toEqual(['missing', 'range'])
    expect(conflict?.hits[0].priority).toBe(1)
    expect(conflict?.hits[1].priority).toBe(2)
    expect(conflict?.risk).toBe('high')
  })

  it('detects out-of-range values and abnormal skip answers', () => {
    const dataset = loadSample('云南乡村基线_中文.csv')
    const issues = evaluateIssues([dataset], SAMPLE_CODEBOOK, DEFAULT_RULES)

    expect(issues.some((issue) =>
      issue.rowNumber === 3 && issue.fieldKey === 'annual_income' && !issue.conflict,
    )).toBe(true)
    expect(issues.some((issue) =>
      issue.rowNumber === 4 && issue.fieldKey === 'crop_income'
      && issue.hits.some((hit) => hit.ruleId === 'skip'),
    )).toBe(true)
  })

  it('honors rule priority when recommending an action', () => {
    const dataset = loadSample('云南乡村基线_中文.csv')
    const reordered = [DEFAULT_RULES[1], DEFAULT_RULES[0], DEFAULT_RULES[2]]
    const issues = evaluateIssues([dataset], SAMPLE_CODEBOOK, reordered)
    const conflict = issues.find((issue) => issue.fieldKey === 'land_area' && issue.conflict)
    expect(conflict?.recommendedRuleId).toBe('range')
  })
})

describe('batch repair and undo snapshot', () => {
  it('reverts the rule hit list when the pre-batch snapshot is restored', () => {
    const datasets = [
      loadSample('云南乡村基线_中文.csv'),
      loadSample('yunnan_baseline_EN.csv'),
      loadSample('yunnan_baseline_FR.csv'),
    ]
    const before: AppDataSnapshot = { datasets, decisions: {}, pendingReviews: [] }
    const beforeIssues = evaluateIssues(datasets, SAMPLE_CODEBOOK, DEFAULT_RULES)
    const batch = applyBatch(before, beforeIssues)
    const afterIssues = evaluateIssues(batch.snapshot.datasets, SAMPLE_CODEBOOK, DEFAULT_RULES)

    expect(batch.appliedCount).toBeGreaterThan(0)
    expect(afterIssues.length).toBeLessThan(beforeIssues.length)
    expect(batch.snapshot.pendingReviews.length).toBeGreaterThan(0)

    const restored = cloneSnapshot(before)
    const restoredIssues = evaluateIssues(restored.datasets, SAMPLE_CODEBOOK, DEFAULT_RULES)
    expect(restoredIssues.map((issue) => issue.key)).toEqual(beforeIssues.map((issue) => issue.key))
    expect(restored.pendingReviews).toEqual([])
  })
})
