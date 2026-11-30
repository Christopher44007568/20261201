import type {
  AttachmentFile,
  Chapter,
  CheckReport,
  Issue,
  MergeResult,
  ParsedTemplate,
  TocEntry,
} from './types'
import { checkHeadingLevels, countWords, normalizeName } from './chapter'

export type Assignments = Record<string, string | null>

function chapterMatchesSlot(chapter: Chapter, slotTitle: string): boolean {
  const slot = normalizeName(slotTitle)
  if (!slot) return false
  const byTitle = normalizeName(chapter.title)
  const byFile = normalizeName(chapter.fileName)
  return (
    byTitle === slot ||
    byFile === slot ||
    (byTitle.length > 1 && (byTitle.includes(slot) || slot.includes(byTitle))) ||
    (byFile.length > 1 && (byFile.includes(slot) || slot.includes(byFile)))
  )
}

/** 按导入顺序自动匹配：每个槽位取第一个匹配章节，其余留给报告 */
export function autoAssign(template: ParsedTemplate, chapters: Chapter[]): Assignments {
  const assignments: Assignments = {}
  const used = new Set<string>()
  for (const slot of template.slots) {
    const hit = chapters.find((c) => !used.has(c.id) && chapterMatchesSlot(c, slot.title))
    assignments[slot.id] = hit ? hit.id : null
    if (hit) used.add(hit.id)
  }
  return assignments
}

export function emptyReport(): CheckReport {
  return {
    missingSlots: [],
    duplicateChapters: [],
    unusedTemplateItems: [],
    unmatchedChapters: [],
    headingIssues: [],
    wordCountIssues: [],
    attachmentIssues: [],
    footnoteIssues: [],
    templateWarnings: [],
  }
}

export function buildReport(
  template: ParsedTemplate,
  chapters: Chapter[],
  assignments: Assignments,
  attachments: AttachmentFile[],
): CheckReport {
  const report = emptyReport()
  const assignedIds = new Set(Object.values(assignments).filter(Boolean) as string[])

  for (const slot of template.slots) {
    const chapterId = assignments[slot.id]
    if (!chapterId) {
      if (slot.required) {
        report.missingSlots.push({
          level: 'error',
          message: `缺少必填章节「${slot.title}」`,
        })
      } else {
        report.unusedTemplateItems.push({
          level: 'info',
          message: `可选章节「${slot.title}」未使用`,
        })
      }
      continue
    }
    const chapter = chapters.find((c) => c.id === chapterId)
    if (!chapter) continue
    if (slot.maxWords !== null && chapter.wordCount > slot.maxWords) {
      report.wordCountIssues.push({
        level: 'error',
        message: `「${slot.title}」正文 ${chapter.wordCount} 字，超出上限 ${slot.maxWords} 字`,
      })
    }
    report.headingIssues.push(...checkHeadingLevels(chapter))
  }

  for (const chapter of chapters) {
    if (assignedIds.has(chapter.id)) continue
    const matchedSlot = template.slots.find((s) => chapterMatchesSlot(chapter, s.title))
    if (matchedSlot) {
      report.duplicateChapters.push({
        level: 'warning',
        message: `章节「${chapter.title}」（${chapter.fileName}）与槽位「${matchedSlot.title}」重复，未纳入合并`,
      })
    } else {
      report.unmatchedChapters.push({
        level: 'warning',
        message: `章节「${chapter.title}」（${chapter.fileName}）未匹配模板中的任何槽位`,
      })
    }
  }

  const normalizedFiles = attachments.map((a) => normalizeName(a.name))
  for (const item of template.attachments) {
    const target = normalizeName(item)
    const hit = normalizedFiles.some(
      (f) => f.length > 0 && (f.includes(target) || target.includes(f)),
    )
    if (hit) {
      report.attachmentIssues.push({ level: 'info', message: `附件「${item}」已提供` })
    } else {
      report.attachmentIssues.push({ level: 'error', message: `附件「${item}」缺失` })
      report.unusedTemplateItems.push({
        level: 'warning',
        message: `模板附件清单项「${item}」未使用（未提供对应文件）`,
      })
    }
  }

  for (const raw of template.unknownDirectives) {
    report.templateWarnings.push({ level: 'warning', message: `无法识别的模板指令：${raw}` })
  }
  return report
}

const FOOTNOTE_DEF_RE = /^\[\^([^\]]+)\]:\s*(.*)$/
const FOOTNOTE_REF_RE = /\[\^([^\]]+)\]/g
const HEADING_LINE_RE = /^(#{1,6})\s+(.+?)\s*#*\s*$/

interface FootnoteState {
  counter: number
  keys: Map<string, number>
  definitions: { label: string; text: string }[]
  issues: Issue[]
}

/** 将单个章节正文中的脚注重新编号，定义统一收集到文末 */
function rewriteFootnotes(chapter: Chapter, body: string, state: FootnoteState): string {
  const lines = body.split('\n')
  const kept: string[] = []
  const defs = new Map<string, string>()
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(FOOTNOTE_DEF_RE)
    if (m) {
      let text = m[2]
      while (i + 1 < lines.length && /^(?:\s{2,}|\t)\S/.test(lines[i + 1])) {
        i++
        text += ' ' + lines[i].trim()
      }
      defs.set(m[1], text)
    } else {
      kept.push(lines[i])
    }
  }

  const referenced = new Set<string>()
  const text = kept.join('\n').replace(FOOTNOTE_REF_RE, (raw, label: string) => {
    if (!defs.has(label)) {
      state.issues.push({
        level: 'warning',
        message: `《${chapter.title}》引用了未定义的脚注 [^${label}]`,
      })
      return raw
    }
    referenced.add(label)
    const key = `${chapter.id}::${label}`
    let num = state.keys.get(key)
    if (num === undefined) {
      num = ++state.counter
      state.keys.set(key, num)
      state.definitions.push({ label: `[^${num}]`, text: defs.get(label)! })
    }
    return `[^${num}]`
  })

  for (const label of defs.keys()) {
    if (!referenced.has(label)) {
      state.issues.push({
        level: 'info',
        message: `《${chapter.title}》的脚注 [^${label}] 定义后未被引用，已忽略`,
      })
    }
  }
  return text
}

/** 正文中残留的 H1 降为 H2，保证全文只有槽位标题是一级标题 */
function demoteTopHeadings(body: string): string {
  return body
    .split('\n')
    .map((line) => (HEADING_LINE_RE.test(line) && line.startsWith('# ') ? `#${line}` : line))
    .join('\n')
}

export interface MergeOutput extends MergeResult {
  footnoteIssues: Issue[]
}

/**
 * 按给定槽位顺序合并文档：生成完整 Markdown、目录与总字数。
 * 顺序变化会直接影响目录、脚注编号与总字数（调用方用计算属性保证同步）。
 */
export function mergeDocument(
  template: ParsedTemplate,
  chapters: Chapter[],
  assignments: Assignments,
  slotOrder: string[],
): MergeOutput {
  const state: FootnoteState = { counter: 0, keys: new Map(), definitions: [], issues: [] }
  const parts: string[] = []
  if (template.header) parts.push(template.header)

  const orderedSlots = slotOrder
    .map((id) => template.slots.find((s) => s.id === id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s))

  for (const slot of orderedSlots) {
    const chapterId = assignments[slot.id]
    const chapter = chapters.find((c) => c.id === chapterId)
    if (!chapter) continue
    if (slot.preamble) parts.push(slot.preamble)
    let body = demoteTopHeadings(chapter.body)
    body = rewriteFootnotes(chapter, body, state)
    parts.push(`# ${slot.title}`)
    parts.push(body)
  }

  if (template.footer) parts.push(template.footer)
  if (state.definitions.length > 0) {
    parts.push(state.definitions.map((d) => `${d.label}: ${d.text}`).join('\n'))
  }

  const markdown = parts.join('\n\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'

  const toc: TocEntry[] = []
  let inFence = false
  let anchorIndex = 0
  for (const line of markdown.split('\n')) {
    if (/^\s*```/.test(line)) inFence = !inFence
    if (inFence) continue
    const h = line.match(HEADING_LINE_RE)
    if (!h) continue
    const level = h[1].length
    if (level > 3) continue
    anchorIndex++
    toc.push({ level, text: h[2].trim(), anchor: `sec-${anchorIndex}` })
  }

  return {
    markdown,
    toc,
    totalWords: countWords(markdown),
    footnoteCount: state.definitions.length,
    footnoteIssues: state.issues,
  }
}
