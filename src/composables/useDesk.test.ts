import { beforeEach, describe, expect, it } from 'vitest'
import { useDesk } from './useDesk'

const desk = useDesk()
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

describe('desk history', () => {
  beforeEach(() => {
    localStorage.clear()
    desk.resetWorkspace()
  })

  it('restores the heading text, number mode and both number columns after undo', () => {
    const before = {
      groups: clone(desk.state.groups),
      zhNumbers: desk.headingViews.value
        .filter((heading) => heading.docId === 'zh')
        .map((heading) => [heading.id, heading.displayNumber]),
      enNumbers: desk.headingViews.value
        .filter((heading) => heading.docId === 'en')
        .map((heading) => [heading.id, heading.displayNumber]),
    }

    desk.updateHeading('zh-10', {
      title: '筛选、导出与共享',
      level: 3,
      numberMode: 'manual',
      manualNumber: '9.9',
      body: '局部修改后的正文。',
    })

    expect(
      desk.headingViews.value.find((heading) => heading.id === 'zh-10')?.displayNumber,
    ).toBe('9.9')
    expect(desk.lastScope.value.tocIds).toContain('en-10')

    desk.undo()

    expect(desk.headingViews.value.find((heading) => heading.id === 'zh-10')?.title).toBe('筛选与导出')
    expect(desk.headingViews.value.find((heading) => heading.id === 'zh-10')?.displayNumber).toBe('3.2')
    expect(desk.headingViews.value.find((heading) => heading.id === 'en-10')?.displayNumber).toBe('3.2')
    expect(desk.state.groups).toEqual(before.groups)
    expect(
      desk.headingViews.value
        .filter((heading) => heading.docId === 'zh')
        .map((heading) => [heading.id, heading.displayNumber]),
    ).toEqual(before.zhNumbers)
    expect(
      desk.headingViews.value
        .filter((heading) => heading.docId === 'en')
        .map((heading) => [heading.id, heading.displayNumber]),
    ).toEqual(before.enNumbers)
  })

  it('restores the full one-to-many structure and reference hints after undoing a reconnect', () => {
    const originalGroups = clone(desk.state.groups)
    const originalNumbers = desk.headingViews.value.map((heading) => [
      heading.id,
      heading.displayNumber,
    ])

    desk.splitHeading('en-15')
    const detached = desk.state.groups.find(
      (group) => group.en.includes('en-15') && !group.zh.length,
    )!
    desk.toggleGroupForMerge('group-14')
    desk.toggleGroupForMerge(detached.id)
    desk.mergeSelectedGroups()

    const merged = desk.state.groups.find((group) => group.id === 'group-14')!
    expect(merged.zh).toEqual(['zh-14'])
    expect(merged.en).toEqual(['en-14', 'en-15'])

    desk.undo()
    expect(desk.state.groups).toHaveLength(originalGroups.length + 1)
    expect(
      desk.referenceViews.value.find((reference) => reference.id === 'ref-12')?.status,
    ).toBe('warning')

    desk.undo()

    expect(desk.state.groups).toEqual(originalGroups)
    expect(
      desk.referenceViews.value.find((reference) => reference.id === 'ref-12')?.status,
    ).toBe('resolved')
    expect(
      desk.headingViews.value.map((heading) => [heading.id, heading.displayNumber]),
    ).toEqual(originalNumbers)
  })
})
