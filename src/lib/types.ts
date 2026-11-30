export interface TemplateSlot {
  id: string
  title: string
  required: boolean
  maxWords: number | null
  /** 模板中位于该槽位之前、上一个槽位之后的固定文本，随槽位一起移动 */
  preamble: string
}

export interface ParsedTemplate {
  /** 第一个槽位之前的固定文本（文档头部） */
  header: string
  /** 最后一个槽位之后的固定文本（文档尾部） */
  footer: string
  slots: TemplateSlot[]
  attachments: string[]
  /** 无法识别的 @ 指令行，作为警告提示 */
  unknownDirectives: string[]
}

export interface Chapter {
  id: string
  fileName: string
  title: string
  /** 去掉首个 H1 标题后的正文 */
  body: string
  wordCount: number
  headings: { level: number; text: string }[]
}

export interface AttachmentFile {
  name: string
}

export type IssueLevel = 'error' | 'warning' | 'info'

export interface Issue {
  level: IssueLevel
  message: string
}

export interface CheckReport {
  missingSlots: Issue[]
  duplicateChapters: Issue[]
  unusedTemplateItems: Issue[]
  unmatchedChapters: Issue[]
  headingIssues: Issue[]
  wordCountIssues: Issue[]
  attachmentIssues: Issue[]
  footnoteIssues: Issue[]
  templateWarnings: Issue[]
}

export interface TocEntry {
  level: number
  text: string
  anchor: string
}

export interface MergeResult {
  markdown: string
  toc: TocEntry[]
  totalWords: number
  footnoteCount: number
}
