import { describe, expect, it } from 'vitest'
import { SAMPLE_RECORDS } from '../data/sampleRecords'
import type { CandidateDecision } from '../types'
import {
  buildMergedRecord,
  candidateIdFor,
  defaultMergeChoices,
  openCandidates,
  screenDuplicates,
} from './matcher'
import {
  normalizeAddress,
  normalizeExternalId,
  normalizeInstitutionName,
  tokenizeAddress,
} from './normalize'

function pairSignals(leftName: string, rightName: string) {
  const candidate = screenDuplicates(SAMPLE_RECORDS).find((item) => {
    const left = SAMPLE_RECORDS.find((record) => record.id === item.leftId)
    const right = SAMPLE_RECORDS.find((record) => record.id === item.rightId)
    return (
      (left?.name === leftName && right?.name === rightName) ||
      (left?.name === rightName && right?.name === leftName)
    )
  })
  return candidate?.signals.map((signal) => signal.code) ?? []
}

describe('text normalization', () => {
  it('normalizes traditional Chinese and full-width characters', () => {
    expect(normalizeInstitutionName('上海雲帆數字科技有限公司')).toBe(
      normalizeInstitutionName('上海云帆数字科技有限公司'),
    )
    expect(normalizeAddress('上海市徐匯區漕溪北路８８号')).toBe(
      normalizeAddress('上海市徐汇区漕溪北路88号'),
    )
    expect(normalizeExternalId('pd-sh-００８')).toBe('PDSH008')
  })

  it('extracts the same address fragments regardless of order', () => {
    const ordered = tokenizeAddress('上海市静安区南京西路1266号恒隆广场2座18层')
    const reordered = tokenizeAddress('恒隆广场2座18层，南京西路1266号，静安区，上海市')
    expect(new Set(ordered)).toEqual(new Set(reordered))
  })
})

describe('sample screening', () => {
  it('covers simplified/traditional and full-width variants', () => {
    const signals = pairSignals('上海雲帆數字科技有限公司', '上海云帆数字科技有限公司')
    expect(signals).toContain('name_exact')
    expect(signals).toContain('address_exact')

    const fullWidthSignals = pairSignals('上海晨光社区服务中心', '上海晨光社區服務中心')
    expect(fullWidthSignals).toContain('name_exact')
    expect(fullWidthSignals).toContain('alias')
  })

  it('covers abbreviations and reordered addresses', () => {
    const abbreviationSignals = pairSignals(
      '上海交通大学医学院附属瑞金医院',
      '瑞金医院',
    )
    expect(abbreviationSignals).toContain('abbreviation')
    expect(abbreviationSignals).toContain('alias')

    const reorderedSignals = pairSignals(
      '上海静安城市更新研究中心',
      '上海静安城市更新研究中心',
    )
    expect(reorderedSignals).toContain('address_reordered')
  })
})

describe('decision safety', () => {
  it('keeps rejected pairs out after a changed re-screen', () => {
    const firstScreen = screenDuplicates(SAMPLE_RECORDS)
    const target = firstScreen.find((candidate) => {
      const left = SAMPLE_RECORDS.find((record) => record.id === candidate.leftId)
      const right = SAMPLE_RECORDS.find((record) => record.id === candidate.rightId)
      return left?.name.includes('云帆') && right?.name.includes('雲帆')
    })
    expect(target).toBeDefined()

    const rejected: CandidateDecision = {
      candidateId: target!.id,
      status: 'rejected',
      decidedAt: '2026-12-01T00:00:00.000Z',
      leftName: '上海云帆数字科技有限公司',
      rightName: '上海雲帆數字科技有限公司',
    }
    const secondScreen = screenDuplicates(SAMPLE_RECORDS, {
      minScore: 55,
      includeAddress: true,
      includeAbbreviation: true,
    })
    const visible = openCandidates(secondScreen, { [target!.id]: rejected })

    expect(secondScreen.some((candidate) => candidate.id === target!.id)).toBe(true)
    expect(visible.some((candidate) => candidate.id === target!.id)).toBe(false)
  })

  it('uses stable candidate ids for re-screening', () => {
    expect(candidateIdFor('org-b', 'org-a')).toBe(candidateIdFor('org-a', 'org-b'))
  })
})

describe('merge preview', () => {
  it('can preserve both aliases and both external identifiers', () => {
    const left = SAMPLE_RECORDS[0]
    const right = SAMPLE_RECORDS[1]
    const choices = {
      ...defaultMergeChoices(left, right),
      aliases: 'union' as const,
      externalId: 'union' as const,
      address: 'left' as const,
    }
    const merged = buildMergedRecord(left, right, choices, 'merged-test')
    expect(merged.name).toBe(left.name)
    expect(merged.aliases.some((alias) => alias.includes('雲帆'))).toBe(true)
    expect(merged.address).toBe(left.address)
    expect(merged.source).toContain(left.source)
    expect(merged.source).toContain(right.source)
    expect(merged.mergedFrom).toHaveLength(2)
  })
})
