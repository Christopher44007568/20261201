import { beforeEach, describe, expect, it } from 'vitest'
import { useReviewStore } from '../src/store/reviewStore'
import type { RegulationVersion, VersionSlot } from '../src/types'

const makeVersions = (texts: string[]): RegulationVersion[] =>
  texts.map((rawText, slot) => ({
    slot: slot as VersionSlot,
    label: `V${slot + 1}`,
    importedAt: slot,
    rawText
  }))

const THREE_VERSIONS = () =>
  makeVersions([
    '第一条 初始条款。保持不变的内容。',
    '第一条 初始条款。保持不变的内容。\n第二条 新增条款。这是新增的语义片段。',
    '第一条 初始条款。保持不变的内容。\n第二条 新增条款。这是被修改后的语义片段。'
  ])

describe('审阅 store 验收场景', () => {
  beforeEach(() => {
    localStorage.clear()
    useReviewStore().resetAll()
  })

  it('新增片段在后续版本被替换后，批注仍锚定同一 sid', () => {
    const store = useReviewStore()
    THREE_VERSIONS().forEach((version) =>
      store.importVersion(version.slot, version.label, version.rawText)
    )

    const article2 = store.aligned.value.find((item) => item.number === '第二条')!
    const addFragment = article2.fragments.find(
      (fragment) =>
        fragment.transition === 0 &&
        fragment.kind === 'add' &&
        fragment.newText === '这是新增的语义片段。'
    )!

    store.addAnnotation({
      sid: addFragment.sid,
      transition: 0,
      kind: 'add',
      author: '法务甲',
      content: '新增依据需补充文号。',
      anchorText: addFragment.newText
    })

    const replaceFragment = article2.fragments.find(
      (fragment) => fragment.transition === 1 && fragment.kind === 'replace'
    )!
    expect(replaceFragment.sid).toBe(addFragment.sid)

    const anchored = store.annotationsFor(replaceFragment.sid)
    expect(anchored).toHaveLength(1)
    expect(anchored[0].content).toBe('新增依据需补充文号。')
  })

  it('开启「只看未处理变更」不会删除或移动批注', () => {
    const store = useReviewStore()
    THREE_VERSIONS().forEach((version) =>
      store.importVersion(version.slot, version.label, version.rawText)
    )
    const fragment = store
      .aligned.value.flatMap((article) => article.fragments)
      .find((item) => item.kind === 'add')!
    store.addAnnotation({
      sid: fragment.sid,
      transition: fragment.transition,
      kind: fragment.kind,
      author: '审阅人',
      content: '待核对。',
      anchorText: fragment.newText
    })

    expect(store.state.annotations).toHaveLength(1)
    store.toggleUnresolvedOnly()
    expect(store.state.onlyUnresolved).toBe(true)
    expect(store.state.annotations).toHaveLength(1)
    expect(store.visibleArticles.value.length).toBeGreaterThan(0)

    const transitionFragments = store
      .aligned.value
      .flatMap((article) => article.fragments)
      .filter((item) => item.transition === store.state.activeTransition)
    transitionFragments.forEach((item) =>
      store.setFragmentStatus(item.sid, item.transition, 'resolved')
    )
    expect(store.visibleArticles.value.length).toBe(0)
    expect(store.state.annotations).toHaveLength(1)

    store.toggleUnresolvedOnly()
    expect(store.annotationsFor(fragment.sid)).toHaveLength(1)
  })

  it('重新导入版本文本后，确定性 sid 让批注继续命中', () => {
    const store = useReviewStore()
    const versions = THREE_VERSIONS()
    versions.forEach((version) =>
      store.importVersion(version.slot, version.label, version.rawText)
    )
    const fragment = store
      .aligned.value.flatMap((article) => article.fragments)
      .find((item) => item.transition === 0 && item.kind === 'add')!
    const sid = fragment.sid

    versions.forEach((version) =>
      store.importVersion(version.slot, version.label, version.rawText)
    )
    expect(store.annotationsFor(sid)).toHaveLength(0)
    store.addAnnotation({
      sid,
      transition: 0,
      kind: 'add',
      author: '审阅人',
      content: '重新导入后仍可锚定。',
      anchorText: fragment.newText
    })
    versions.forEach((version) =>
      store.importVersion(version.slot, version.label, version.rawText)
    )
    expect(store.annotationsFor(sid)[0].content).toBe('重新导入后仍可锚定。')
  })
})
