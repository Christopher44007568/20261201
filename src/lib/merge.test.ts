import { describe, expect, it } from 'vitest'
import { parseTemplate } from './template'
import { checkHeadingLevels, countWords, normalizeName, parseChapter } from './chapter'
import { autoAssign, buildReport, mergeDocument, type Assignments } from './merge'
import type { Chapter } from './types'

const TEMPLATE = `# 某某基金申请书

申请人：张三

<!-- @slot 研究背景 | required | max:50 -->

<!-- @slot 研究方案 | required -->

本节为可选内容。

<!-- @slot 补充说明 -->

<!-- @attachment 伦理审查批件 -->
<!-- @attachment 数据授权书 -->

文末固定声明。`

function makeChapter(name: string, body: string, index: number): Chapter {
  return parseChapter(name, body, index)
}

describe('parseTemplate', () => {
  const tpl = parseTemplate(TEMPLATE)

  it('解析槽位及属性', () => {
    expect(tpl.slots.map((s) => s.title)).toEqual(['研究背景', '研究方案', '补充说明'])
    expect(tpl.slots[0].required).toBe(true)
    expect(tpl.slots[0].maxWords).toBe(50)
    expect(tpl.slots[2].required).toBe(false)
  })

  it('拆分头部、前置文本与尾部', () => {
    expect(tpl.header).toContain('申请人：张三')
    expect(tpl.slots[2].preamble).toContain('本节为可选内容')
    expect(tpl.footer).toContain('文末固定声明')
  })

  it('解析附件清单', () => {
    expect(tpl.attachments).toEqual(['伦理审查批件', '数据授权书'])
  })
})

describe('parseChapter / countWords', () => {
  it('取首个 H1 为标题并从正文移除', () => {
    const c = makeChapter('a.md', '# 研究背景\n\n正文内容。', 0)
    expect(c.title).toBe('研究背景')
    expect(c.body).toBe('正文内容。')
  })

  it('中文字符逐字计数，英文按词计数', () => {
    expect(countWords('你好世界 hello world')).toBe(6)
  })

  it('normalizeName 去除序号前缀', () => {
    expect(normalizeName('01-研究背景.md')).toBe('研究背景')
    expect(normalizeName('一、研究方案.md')).toBe('研究方案')
  })
})

describe('autoAssign / buildReport', () => {
  const tpl = parseTemplate(TEMPLATE)
  const chapters = [
    makeChapter('01-研究背景.md', '# 研究背景\n\n背景正文。', 0),
    makeChapter('研究背景-终稿.md', '# 研究背景\n\n另一版背景。', 1),
    makeChapter('研究方案.md', '# 研究方案\n\n方案正文。', 2),
    makeChapter('随便笔记.md', '# 读书笔记\n\n无关内容。', 3),
  ]

  it('自动匹配并分别报告重复与未匹配章节', () => {
    const assignments = autoAssign(tpl, chapters)
    expect(assignments[tpl.slots[0].id]).toBe('chapter-0')
    const report = buildReport(tpl, chapters, assignments, [])
    expect(report.duplicateChapters).toHaveLength(1)
    expect(report.duplicateChapters[0].message).toContain('研究背景-终稿')
    expect(report.unmatchedChapters).toHaveLength(1)
    expect(report.unmatchedChapters[0].message).toContain('随便笔记')
  })

  it('分别报告缺失章节与模板未使用项', () => {
    const assignments: Assignments = { [tpl.slots[0].id]: 'chapter-0' }
    const report = buildReport(tpl, chapters, assignments, [])
    expect(report.missingSlots.map((i) => i.message)).toEqual(['缺少必填章节「研究方案」'])
    const unused = report.unusedTemplateItems.map((i) => i.message).join('\n')
    expect(unused).toContain('可选章节「补充说明」未使用')
    expect(unused).toContain('模板附件清单项「伦理审查批件」未使用')
  })

  it('字数超限与附件缺失检查', () => {
    const long = makeChapter('研究背景.md', `# 研究背景\n\n${'字'.repeat(60)}`, 0)
    const assignments = autoAssign(tpl, [long])
    const report = buildReport(tpl, [long], assignments, [{ name: '伦理审查批件.pdf' }])
    expect(report.wordCountIssues[0].message).toContain('超出上限 50')
    const attach = report.attachmentIssues.map((i) => `${i.level}:${i.message}`)
    expect(attach).toContain('info:附件「伦理审查批件」已提供')
    expect(attach).toContain('error:附件「数据授权书」缺失')
  })
})

describe('checkHeadingLevels', () => {
  it('报告正文 H1 与层级跳跃', () => {
    const c = makeChapter('a.md', '# 标题\n\n#### 跳级\n\n# 多余一级', 0)
    const messages = checkHeadingLevels(c).map((i) => i.message).join('\n')
    expect(messages).toContain('一级标题「多余一级」')
    expect(messages).toContain('层级跳跃')
  })
})

describe('mergeDocument', () => {
  const tpl = parseTemplate(`<!-- @slot 甲 | required -->\n\n<!-- @slot 乙 | required -->`)
  const chapters = [
    makeChapter('甲.md', '# 甲\n\n甲的内容[^note]。\n\n[^note]: 甲的注释', 0),
    makeChapter('乙.md', '# 乙\n\n乙的内容[^note]与[^other]。\n\n[^note]: 乙的注释\n[^other]: 另一条', 1),
  ]
  const assignments: Assignments = {
    [tpl.slots[0].id]: 'chapter-0',
    [tpl.slots[1].id]: 'chapter-1',
  }

  it('跨章节脚注重编号且同名标签不冲突', () => {
    const out = mergeDocument(tpl, chapters, assignments, [tpl.slots[0].id, tpl.slots[1].id])
    expect(out.markdown).toContain('甲的内容[^1]')
    expect(out.markdown).toContain('乙的内容[^2]与[^3]')
    expect(out.markdown).toContain('[^1]: 甲的注释')
    expect(out.markdown).toContain('[^2]: 乙的注释')
    expect(out.footnoteCount).toBe(3)
  })

  it('调整顺序后目录、脚注编号与总字数同步变化', () => {
    const normal = mergeDocument(tpl, chapters, assignments, [tpl.slots[0].id, tpl.slots[1].id])
    const reversed = mergeDocument(tpl, chapters, assignments, [tpl.slots[1].id, tpl.slots[0].id])
    expect(normal.toc.map((t) => t.text)).toEqual(['甲', '乙'])
    expect(reversed.toc.map((t) => t.text)).toEqual(['乙', '甲'])
    expect(reversed.markdown).toContain('乙的内容[^1]与[^2]')
    expect(reversed.markdown).toContain('甲的内容[^3]')
    expect(reversed.totalWords).toBe(normal.totalWords)
    expect(normal.totalWords).toBeGreaterThan(0)
  })

  it('未分配的槽位不进入合并结果', () => {
    const out = mergeDocument(tpl, chapters, { [tpl.slots[0].id]: 'chapter-0' }, [
      tpl.slots[0].id,
      tpl.slots[1].id,
    ])
    expect(out.markdown).not.toContain('# 乙')
    expect(out.toc.map((t) => t.text)).toEqual(['甲'])
  })
})
