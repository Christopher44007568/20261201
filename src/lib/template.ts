import type { ParsedTemplate, TemplateSlot } from './types'

const SLOT_RE = /^<!--\s*@slot\s+(.+?)\s*-->\s*$/
const ATTACHMENT_RE = /^<!--\s*@attachment\s+(.+?)\s*-->\s*$/
const DIRECTIVE_RE = /^<!--\s*@(\w+)/

interface SlotOptions {
  title: string
  required: boolean
  maxWords: number | null
}

function parseSlotOptions(raw: string): SlotOptions {
  const parts = raw.split('|').map((p) => p.trim()).filter(Boolean)
  const opts: SlotOptions = { title: parts[0] ?? '', required: false, maxWords: null }
  for (const part of parts.slice(1)) {
    if (/^required$/i.test(part) || part === '必填') {
      opts.required = true
    } else {
      const m = part.match(/^(?:max|maxWords|上限)[:：]?\s*(\d+)$/i)
      if (m) opts.maxWords = parseInt(m[1], 10)
    }
  }
  return opts
}

/**
 * 解析本地模板 Markdown。
 * 指令（HTML 注释形式，不会出现在渲染结果中）：
 *   <!-- @slot 研究背景 | required | max:2000 -->
 *   <!-- @attachment 伦理审查批件 -->
 * 槽位之间出现的普通文本作为该槽位的“前置固定文本”，随章节顺序一起移动；
 * 第一个槽位之前 / 最后一个槽位之后的文本分别作为文档头部与尾部。
 */
export function parseTemplate(source: string): ParsedTemplate {
  const lines = source.split(/\r?\n/)
  const slots: TemplateSlot[] = []
  const attachments: string[] = []
  const unknownDirectives: string[] = []
  const headerLines: string[] = []
  let pending: string[] = []
  let seenSlot = false

  for (const line of lines) {
    const slotMatch = line.match(SLOT_RE)
    if (slotMatch) {
      const opts = parseSlotOptions(slotMatch[1])
      const slot: TemplateSlot = {
        id: `slot-${slots.length + 1}`,
        title: opts.title,
        required: opts.required,
        maxWords: opts.maxWords,
        preamble: '',
      }
      const text = pending.join('\n').trim()
      pending = []
      if (!seenSlot) {
        if (text) headerLines.push(text)
      } else {
        slot.preamble = text
      }
      slots.push(slot)
      seenSlot = true
      continue
    }
    const attachMatch = line.match(ATTACHMENT_RE)
    if (attachMatch) {
      attachments.push(attachMatch[1].trim())
      continue
    }
    const directive = line.match(DIRECTIVE_RE)
    if (directive) {
      unknownDirectives.push(line.trim())
      continue
    }
    pending.push(line)
  }

  const trailing = pending.join('\n').trim()
  return {
    header: seenSlot ? headerLines.join('\n\n').trim() : trailing,
    footer: seenSlot ? trailing : '',
    slots,
    attachments,
    unknownDirectives,
  }
}
