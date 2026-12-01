import { describe, expect, it } from 'vitest'
import {
  buildHeadingIndex,
  mergeGroups,
  scoreHeadingPair,
  splitHeadingFromGroup,
} from './alignment'
import { computeRecomputeScope } from './incremental'
import { computeDisplayNumbers } from './numbering'
import { buildReferenceViews } from './references'
import { seedState } from '../data/seed'
import type { DeskSnapshot, HeadingGroup } from '../types'

function cloneSeed() {
  return structuredClone(seedState)
}

describe('duplicate heading safety', () => {
  it('rejects matching identical text with different numbering', () => {
    const state = cloneSeed()
    const zh = state.headings.find((heading) => heading.id === 'zh-09')!
    const enSectionOne = state.headings.find((heading) => heading.id === 'en-09')!
    const enSectionTwo = state.headings.find((heading) => heading.id === 'en-12')!

    const correct = scoreHeadingPair(zh, enSectionOne)
    const duplicate = scoreHeadingPair(zh, enSectionTwo)

    expect(correct.blocked).toBe(false)
    expect(duplicate.blocked).toBe(true)
    expect(duplicate.reason).toContain('编号不同')
  })

  it('keeps both duplicate heading pairs in independent groups', () => {
    const state = cloneSeed()
    const index = buildHeadingIndex(state.groups, state.headings)
    expect(index.groupByHeading.get('zh-09')).not.toBe(index.groupByHeading.get('zh-12'))
    expect(index.groupByHeading.get('en-09')).not.toBe(index.groupByHeading.get('en-12'))
    expect(index.counterpartByHeading.get('zh-09')).toEqual(['en-09'])
    expect(index.counterpartByHeading.get('zh-12')).toEqual(['en-12'])
  })
})

describe('one-to-many split and reconnect', () => {
  it('splits an English member and reconnects without losing any heading', () => {
    const original = cloneSeed().groups
    const target = original.find((group) => group.id === 'group-14')!
    expect(target.zh).toEqual(['zh-14'])
    expect(target.en).toEqual(['en-14', 'en-15'])

    const split = splitHeadingFromGroup(original, 'en-15')
    const detached = split.find(
      (group) => group.id !== 'group-14' && group.en.includes('en-15'),
    )!
    expect(detached.zh).toEqual([])
    expect(detached.en).toEqual(['en-15'])

    const reconnected = mergeGroups(split, ['group-14', detached.id])
    const restored: HeadingGroup = reconnected.find((group) => group.id === 'group-14')!
    expect(restored.zh).toEqual(['zh-14'])
    expect(restored.en).toEqual(['en-14', 'en-15'])
    expect(reconnected.reduce((total, group) => total + group.zh.length + group.en.length, 0)).toBe(
      original.reduce((total, group) => total + group.zh.length + group.en.length, 0),
    )
  })

  it('marks a cross reference as warning after split and resolves it after reconnect', () => {
    const state = cloneSeed()
    const split = splitHeadingFromGroup(state.groups, 'en-15')
    const detached = split.find((group) => group.id !== 'group-14' && group.en.includes('en-15'))!
    const splitWarnings = buildReferenceViews({
      headings: state.headings,
      groups: split,
      references: state.references,
    })
    expect(splitWarnings.find((reference) => reference.id === 'ref-12')?.status).toBe('warning')

    const reconnected = mergeGroups(split, ['group-14', detached.id])
    const reconnectedRefs = buildReferenceViews({
      headings: state.headings,
      groups: reconnected,
      references: state.references,
    })
    expect(reconnectedRefs.find((reference) => reference.id === 'ref-12')?.status).toBe('resolved')
  })
})

describe('numbering', () => {
  it('derives automatic numbers while preserving manual values', () => {
    const numbers = computeDisplayNumbers(cloneSeed().headings)
    expect(numbers.get('zh-07')).toBe('2.2')
    expect(numbers.get('zh-09')).toBe('3.1')
    expect(numbers.get('zh-10')).toBe('3.2')
    expect(numbers.get('en-15')).toBe('A.1')
  })
})

describe('incremental recompute', () => {
  it('only reports the edited heading, its counterpart and related references', () => {
    const before = cloneSeed()
    const after = structuredClone(before)
    const heading = after.headings.find((item) => item.id === 'zh-09')!
    heading.title = '指标概览'

    const scope = computeRecomputeScope(before as DeskSnapshot, after as DeskSnapshot, '编辑标题')
    expect(scope.tocIds.sort()).toEqual(['en-09', 'zh-09'])
    expect(scope.refIds.sort()).toEqual(['ref-03', 'ref-08'])
    expect(scope.tocIds).not.toContain('zh-12')
    expect(scope.refIds).not.toContain('ref-04')
  })
})
