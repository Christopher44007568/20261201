import type { Chapter, Issue } from './types'

const HEADING_RE = /^(#{1,6})\s+(.+?)\s*#*\s*$/

/** 去掉文件名中常见的序号前缀与扩展名，用于与模板槽位匹配 */
export function normalizeName(name: string): string {
  return name
    .replace(/\.[^.]+$/, '')
    .replace(/^[\s(（\[【]*\d+[\s)）\]】、._-]*/, '')
    .replace(/^[一二三四五六七八九十]+[、.．\s]/, '')
    .replace(/[\s　]/g, '')
    .toLowerCase()
}

/** 统计正文字数：中日韩字符逐字计数，连续拉丁字母/数字算一个词 */
export function countWords(markdown: string): number {
  const text = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/\[\^[^\]]+\]:?/g, ' ')
    .replace(/[#>*`|\][()!-]/g, ' ')
  let count = 0
  const cjk = text.match(/[一-鿿㐀-䶿豈-﫿]/g)
  if (cjk) count += cjk.length
  const latin = text.match(/[A-Za-z0-9]+(?:[.'-][A-Za-z0-9]+)*/g)
  if (latin) count += latin.length
  return count
}

export function parseChapter(fileName: string, source: string, index: number): Chapter {
  const lines = source.split(/\r?\n/)
  let title = ''
  let titleLine = -1
  const headings: { level: number; text: string }[] = []
  let inFence = false

  lines.forEach((line, i) => {
    if (/^\s*```/.test(line)) inFence = !inFence
    if (inFence) return
    const h = line.match(HEADING_RE)
    if (!h) return
    const level = h[1].length
    const text = h[2].trim()
    headings.push({ level, text })
    if (titleLine === -1 && level === 1) {
      title = text
      titleLine = i
    }
  })

  const body =
    titleLine >= 0 ? lines.filter((_, i) => i !== titleLine).join('\n').trim() : source.trim()
  if (!title) title = fileName.replace(/\.[^.]+$/, '')

  return {
    id: `chapter-${index}`,
    fileName,
    title,
    body,
    wordCount: countWords(body),
    headings,
  }
}

/**
 * 标题级别检查：章节正文不应再出现 H1（槽位标题即 H1），
 * 且标题层级不得跳跃（如 H2 直接到 H4）。
 */
export function checkHeadingLevels(chapter: Chapter): Issue[] {
  const issues: Issue[] = []
  for (const h of chapter.headings) {
    if (h.level === 1 && h.text !== chapter.title) {
      issues.push({
        level: 'warning',
        message: `《${chapter.title}》正文中含有一级标题「${h.text}」，合并时将降为二级`,
      })
    }
  }
  let prev = 1
  for (const h of chapter.headings) {
    if (h.level > prev + 1) {
      issues.push({
        level: 'warning',
        message: `《${chapter.title}》标题层级跳跃：H${prev} 之后直接出现 H${h.level}（「${h.text}」）`,
      })
    }
    prev = h.level
  }
  return issues
}
