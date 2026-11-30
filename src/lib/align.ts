/**
 * 三版本条款对齐引擎。
 *
 * 稳定身份（sid）继承规则：
 * - 首版本片段 sid = 条款编号 + 序号；
 * - 后续版本通过 LCS 与上一版本对齐，命中的片段继承原 sid；
 * - 新增片段使用「条款编号 + 归一化文本哈希」派生确定性 sid；
 * - 删除条款时其片段 sid 不回收，重新出现的同文本片段仍可对上。
 * 批注只引用 sid，与渲染顺序、筛选、虚拟化完全解耦。
 */

import {
  lcsAlign,
  pairChanges,
  type ChangePair
} from './lcs'
import {
  normalizeText,
  parseArticles,
  shortHash,
  splitSegments,
  type ParsedArticle
} from './text'
import type {
  AlignedArticle,
  ArticleVersion,
  DiffFragment,
  InlineChange,
  RegulationVersion,
  Segment,
  VersionSlot
} from '../types'

interface VersionArticle {
  parsed: ParsedArticle
  segments: Segment[]
}

const buildSegments = (article: ParsedArticle): Segment[] =>
  splitSegments(article.body).map((text) => ({
    sid: '',
    norm: normalizeText(text),
    text
  }))

const newSid = (number: string, norm: string, occurrence: number): string =>
  `${number}#h${shortHash(norm)}${occurrence > 0 ? `-${occurrence}` : ''}`

/**
 * 让当前版本片段继承上一版本的 sid；未命中的新增片段获得确定性 sid。
 */
function inheritSids(
  number: string,
  previous: Segment[],
  current: Segment[]
): Segment[] {
  const ops = pairChanges(
    lcsAlign(previous, current, (a, b) => a.norm === b.norm),
    (segment) => segment.norm
  )
  const hashOccurrences = new Map<string, number>()
  return ops.flatMap((pair): Segment[] => {
    if (!pair.newItem) return []
    if (pair.kind === 'keep' || pair.kind === 'replace') {
      return [{ ...pair.newItem, sid: pair.oldItem!.sid }]
    }
    const seen = hashOccurrences.get(pair.newItem.text) ?? 0
    hashOccurrences.set(pair.newItem.text, seen + 1)
    return [{ ...pair.newItem, sid: newSid(number, pair.newItem.text, seen) }]
  })
}

const buildInlineDiff = (oldText: string, newText: string): InlineChange[] => {
  const ops = pairChanges(lcsAlign(Array.from(oldText), Array.from(newText)), (char) => char)
  return ops.flatMap((op): InlineChange[] => {
    if (op.kind === 'keep' && op.oldItem && op.newItem) {
      return [{ kind: 'context', text: op.newItem }]
    }
    const changes: InlineChange[] = []
    if (op.oldItem) changes.push({ kind: 'del', text: op.oldItem })
    if (op.newItem) changes.push({ kind: 'add', text: op.newItem })
    return changes
  })
}

const fragmentSid = (pair: ChangePair<Segment>): string =>
  (pair.newItem ?? pair.oldItem)!.sid

/**
 * 计算相邻两个版本间某条款的差异片段。
 * 条款整体缺失时，另一侧的全部片段按整体新增/删除处理。
 */
function diffTransition(
  transition: number,
  oldArticle: VersionArticle | null,
  newArticle: VersionArticle | null
): DiffFragment[] {
  const oldSegments = oldArticle?.segments ?? []
  const newSegments = newArticle?.segments ?? []
  const pairs = pairChanges(
    lcsAlign(oldSegments, newSegments, (a, b) => a.norm === b.norm),
    (segment) => segment.norm
  )

  return pairs
    .filter((pair) => pair.kind !== 'keep')
    .map((pair): DiffFragment => {
      const sid = fragmentSid(pair)
      const oldText = pair.oldItem?.text ?? ''
      const newText = pair.newItem?.text ?? ''
      return {
        sid,
        kind: pair.kind as DiffFragment['kind'],
        transition,
        oldText,
        newText,
        inline:
          pair.kind === 'replace' ? buildInlineDiff(oldText, newText) : null
      } satisfies DiffFragment
    })
}

const emptyVersion = (slot: VersionSlot): ArticleVersion => ({
  slot,
  exists: false,
  title: '',
  body: '',
  segments: []
})

/**
 * 对齐最多三个连续版本，返回按条款编号排序的对齐结果。
 */
export function alignVersions(versions: RegulationVersion[]): AlignedArticle[] {
  const perVersion: VersionArticle[][] = versions.map((version) => {
    const articles = parseArticles(version.rawText)
    return articles.map((parsed) => ({
      parsed,
      segments: buildSegments(parsed)
    }))
  })

  // 第一遍：跨版本继承 sid。
  perVersion.forEach((articles, slotIndex) => {
    if (slotIndex === 0) {
      articles.forEach((article) => {
        article.segments.forEach((segment, index) => {
          segment.sid = `${article.parsed.number}#s${index}`
        })
      })
      return
    }
    const previousArticles = perVersion[slotIndex - 1]
    articles.forEach((article) => {
      const previous =
        previousArticles.find((candidate) =>
          candidate.parsed.number === article.parsed.number
        )?.segments ?? []
      article.segments = inheritSids(
        article.parsed.number,
        previous,
        article.segments
      )
    })
  })

  const index = new Map<string, AlignedArticle>()
  const ensure = (number: string, order: number): AlignedArticle => {
    let article = index.get(number)
    if (!article) {
      article = {
        number,
        order,
        versions: versions.map((_, slot) => emptyVersion(slot as VersionSlot)),
        fragments: [],
        changed: false
      }
      index.set(number, article)
    }
    article.order = Math.min(article.order, order)
    return article
  }

  perVersion.forEach((articles, slotIndex) => {
    for (const article of articles) {
      const aligned = ensure(article.parsed.number, article.parsed.order)
      aligned.versions[slotIndex] = {
        slot: slotIndex as VersionSlot,
        exists: true,
        title: article.parsed.title,
        body: article.parsed.body,
        segments: article.segments
      }
    }
  })

  for (const article of index.values()) {
    for (let transition = 0; transition < perVersion.length - 1; transition += 1) {
      const oldArticle =
        perVersion[transition].find(
          (candidate) => candidate.parsed.number === article.number
        ) ?? null
      const newArticle =
        perVersion[transition + 1].find(
          (candidate) => candidate.parsed.number === article.number
        ) ?? null
      article.fragments.push(
        ...diffTransition(transition, oldArticle, newArticle)
      )
    }
    article.changed = article.fragments.length > 0
  }

  return [...index.values()].sort((a, b) =>
    a.order === b.order
      ? a.number.localeCompare(b.number, 'zh-Hans-CN')
      : a.order - b.order
  )
}
