/**
 * 法规文本解析与语义切分。
 *
 * 切分策略：以「第X条」拆出条款，条款内部按句末标点与
 * 「（一）/（二）/1.」等分项标记切成带标点的语义片段。
 * 片段是批注与审阅状态的最小锚定单位。
 */

const CN_DIGITS: Record<string, number> = {
  零: 0,
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9
}

/** 将条款编号中的中文数字转为阿拉伯数字，支持到九十九条。 */
export function chineseToNumber(input: string): number | null {
  const text = input.trim()
  if (!text) return null
  if (/^\d+$/.test(text)) return Number(text)
  if (text === '十') return 10
  const tenIndex = text.indexOf('十')
  if (tenIndex === -1) {
    let value = 0
    for (const char of text) {
      if (!(char in CN_DIGITS)) return null
      value = value * 10 + CN_DIGITS[char]
    }
    return value
  }
  const tensPart = tenIndex === 0 ? 1 : CN_DIGITS[text[tenIndex - 1]]
  const onesPart = text[tenIndex + 1] ? CN_DIGITS[text[tenIndex + 1]] : 0
  if (tensPart === undefined || onesPart === undefined) return null
  return tensPart * 10 + onesPart
}

/** 归一化文本：去除所有空白，统一常见标点写法，用于跨版本匹配。 */
export function normalizeText(input: string): string {
  return input
    .replace(/\s+/g, '')
    .replace(/[，,]/g, '，')
    .replace(/[；;]/g, '；')
    .replace(/[：:]/g, '：')
    .replace(/[（(]/g, '（')
    .replace(/[）)]/g, '）')
}

const ITEM_MARKER =
  /(（[一二三四五六七八九十百零\d]+）|[一二三四五六七八九十]+、|\d+(?:\.\d+)*[.、])/g
const SENTENCE_END = /[。；;！!？?]/

/**
 * 将条款正文切成语义片段：
 * 先在分项标记前插入分隔符，再按句末标点切分并保留标点。
 */
export function splitSegments(body: string): string[] {
  const withBreaks = body.replace(ITEM_MARKER, '\n$1')
  const blocks = withBreaks
    .split(/\n+/)
    .map((block) => block.trim())
    .filter(Boolean)

  const segments: string[] = []
  let buffer = ''
  const flush = () => {
    const text = buffer.trim()
    if (text) segments.push(text)
    buffer = ''
  }
  for (const block of blocks) {
    for (const char of block) {
      buffer += char
      if (SENTENCE_END.test(char)) flush()
    }
    flush()
  }
  return segments
}

export interface ParsedArticle {
  number: string
  order: number
  title: string
  body: string
}

const ARTICLE_HEADING = /^\s*第\s*([零一二三四五六七八九十百\d]+)\s*条/

/** 从整份法规文本中解析出条款序列（忽略条号之前的总则/前言段落）。 */
export function parseArticles(rawText: string): ParsedArticle[] {
  const lines = rawText
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

  const articles: ParsedArticle[] = []

  for (const line of lines) {
    const heading = line.match(ARTICLE_HEADING)
    if (heading) {
      const order = chineseToNumber(heading[1]) ?? Number.MAX_SAFE_INTEGER
      const remainder = line
        .slice((heading.index ?? 0) + heading[0].length)
        .replace(/^[\s 　]+/, '')
        .trim()
      const isTitle =
        remainder.length > 0 &&
        remainder.length <= 20 &&
        !/[。；！？?]/.test(remainder)
      articles.push({
        number: `第${heading[1]}条`,
        order,
        title: isTitle ? remainder : '',
        body: isTitle ? '' : remainder
      })
      continue
    }
    const current = articles[articles.length - 1]
    if (!current) continue
    if (!current.title && !/[。；！？?]/.test(line) && line.length <= 20) {
      current.title = line
    } else {
      current.body = current.body ? `${current.body}${line}` : line
    }
  }
  return articles
}

/** 生成短哈希，用于为新增片段构造稳定 sid。 */
export function shortHash(input: string): string {
  let hash = 5381
  for (let index = 0; index < input.length; index += 1) {
    hash = ((hash << 5) + hash + input.charCodeAt(index)) | 0
  }
  return (hash >>> 0).toString(36)
}
