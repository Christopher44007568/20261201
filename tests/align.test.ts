import { describe, expect, it } from 'vitest'
import { alignVersions } from '../src/lib/align'
import { normalizeText, parseArticles, splitSegments } from '../src/lib/text'
import { buildSampleVersions } from '../src/lib/sampleData'
import type { RegulationVersion, VersionSlot } from '../src/types'

const makeVersions = (texts: string[]): RegulationVersion[] =>
  texts.map((rawText, slot) => ({
    slot: slot as VersionSlot,
    label: `V${slot + 1}`,
    importedAt: slot,
    rawText
  }))

describe('文本解析与切分', () => {
  it('按第X条拆分并解析中文序号', () => {
    const articles = parseArticles('第一条 总则\n内容甲。\n第二条 附则\n内容乙。')
    expect(articles.map((article) => article.number)).toEqual(['第一条', '第二条'])
    expect(articles[0].order).toBe(1)
    expect(articles[1].order).toBe(2)
    expect(articles[0].title).toBe('总则')
    expect(articles[0].body).toContain('内容甲')
  })

  it('按句末标点与分项标记切分语义片段', () => {
    const segments = splitSegments('应当遵守下列规定：（一）不得泄露数据。（二）及时报告事件。')
    expect(segments).toHaveLength(3)
    expect(segments[1]).toContain('（一）')
    expect(segments[2]).toContain('（二）')
  })

  it('归一化忽略空白与全半角差异', () => {
    expect(normalizeText(' 数据 安全，（一）')).toBe(normalizeText('数据安全,(一)'))
  })
})

describe('三版本对齐', () => {
  it('未修改片段跨版本继承同一 sid', () => {
    const aligned = alignVersions(buildSampleVersions())
    const article3 = aligned.find((item) => item.number === '第三条')!
    const v1Sid = article3.versions[0].segments[0].sid
    const v2Sid = article3.versions[1].segments[0].sid
    const v3Sid = article3.versions[2].segments[0].sid
    expect(v1Sid).toBe(v2Sid)
    expect(v2Sid).toBe(v3Sid)
  })

  it('识别新增、删除、替换三类差异', () => {
    const aligned = alignVersions(buildSampleVersions())
    const kinds = aligned.flatMap((article) =>
      article.fragments.map((fragment) => fragment.kind)
    )
    expect(kinds).toContain('add')
    expect(kinds).toContain('del')
    expect(kinds).toContain('replace')
  })

  it('替换片段生成字符级红线', () => {
    const aligned = alignVersions(buildSampleVersions())
    const replaceFragments = aligned
      .flatMap((article) => article.fragments)
      .filter((fragment) => fragment.kind === 'replace' && fragment.inline)
    expect(replaceFragments.length).toBeGreaterThan(0)
    expect(replaceFragments.some((fragment) => fragment.inline!.some((part) => part.kind === 'add'))).toBe(true)
    expect(replaceFragments.some((fragment) => fragment.inline!.some((part) => part.kind === 'del'))).toBe(true)
  })

  it('条款整体新增后再替换，片段 sid 保持稳定（验收核心）', () => {
    const versions = makeVersions([
      '第一条 初始条款。保持不变的内容。',
      '第一条 初始条款。保持不变的内容。\n第二条 新增条款。这是新增的语义片段。',
      '第一条 初始条款。保持不变的内容。\n第二条 新增条款。这是被修改后的语义片段。'
    ])
    const aligned = alignVersions(versions)
    const article2 = aligned.find((item) => item.number === '第二条')!

    expect(article2.versions[0].exists).toBe(false)
    const targetText = (text: string) => (segment: { text: string }) => segment.text === text
    const addedSid = article2.versions[1].segments.find(
      targetText('这是新增的语义片段。')
    )!.sid
    const modifiedSid = article2.versions[2].segments.find(
      targetText('这是被修改后的语义片段。')
    )!.sid
    expect(modifiedSid).toBe(addedSid)

    const addFragment = article2.fragments.find(
      (fragment) =>
        fragment.transition === 0 &&
        fragment.kind === 'add' &&
        fragment.newText === '这是新增的语义片段。'
    )!
    const replaceFragment = article2.fragments.find(
      (fragment) => fragment.transition === 1 && fragment.kind === 'replace'
    )!
    // 批注锚定 sid：即便第二次跃迁把新增片段替换掉，锚点仍是同一身份。
    expect(replaceFragment.sid).toBe(addFragment.sid)
  })

  it('同一条款内多个并行片段的增删互不串扰', () => {
    const versions = makeVersions([
      '第一条 混合条款。保留片段甲。删除片段乙。',
      '第一条 混合条款。保留片段甲。新增片段丙。'
    ])
    const aligned = alignVersions(versions)
    const article = aligned[0]
    const keepSid = article.versions[0].segments[0].sid
    expect(article.versions[1].segments[0].sid).toBe(keepSid)
    expect(article.fragments.map((fragment) => fragment.kind).sort()).toEqual([
      'add',
      'del'
    ])
  })
})
