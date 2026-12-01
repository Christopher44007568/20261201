import {
  findAll,
  parseDocument,
  similarity,
  sliceContext,
} from './text';
import type {
  Anchor,
  AnchorResolution,
  Paragraph,
  ResolvedRange,
  TextRange,
} from './types';

export interface AnchorInput extends TextRange {
  text: string;
}

export function createAnchor(input: AnchorInput): Anchor {
  const doc = parseDocument(input.text);
  const { start, end } = input;
  const host =
    doc.paragraphs.find((p) => start >= p.start && end <= p.end) ??
    doc.paragraphs[doc.paragraphs.length - 1]!;
  const { prefix, suffix } = sliceContext(input.text, start, end);
  const now = Date.now();
  return {
    id: `anchor_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    quote: input.text.slice(start, end),
    prefix,
    suffix,
    paragraphHash: host.hash,
    paragraphIndex: host.index,
    startOffset: start,
    endOffset: end,
    startInParagraph: start - host.start,
    endInParagraph: end - host.start,
    createdAt: now,
  };
}

interface ScoredCandidate {
  range: ResolvedRange;
  score: number;
}

function rangesInParagraph(paragraph: Paragraph, quote: string): ResolvedRange[] {
  return findAll(paragraph.text, quote).map((local) => ({
    start: paragraph.start + local,
    end: paragraph.start + local + quote.length,
    paragraphIndex: paragraph.index,
  }));
}

function contextScore(docText: string, anchor: Anchor, range: TextRange): number {
  const { prefix, suffix } = sliceContext(docText, range.start, range.end);
  let score = 0;
  const sharedPrefix = Math.min(prefix.length, anchor.prefix.length);
  for (let i = 1; i <= sharedPrefix; i += 1) {
    if (prefix.slice(prefix.length - i) === anchor.prefix.slice(anchor.prefix.length - i)) {
      score = i;
    } else {
      break;
    }
  }
  const sharedSuffix = Math.min(suffix.length, anchor.suffix.length);
  for (let i = 1; i <= sharedSuffix; i += 1) {
    if (suffix.slice(0, i) === anchor.suffix.slice(0, i)) {
      score += i;
    } else {
      break;
    }
  }
  return score;
}

/**
 * 纯函数锚点解析。同一份 (anchor, 文档文本) 永远得到同一份结果，
 * 这是“恢复旧版本时定位结果可重复”的根本保证。
 */
export function resolveAnchor(anchor: Anchor, docText: string): AnchorResolution {
  const doc = parseDocument(docText);

  // —— 阶段 1：段落内容哈希命中（段落原文未被修改）——
  const hashHits = doc.paragraphs.filter((p) => p.hash === anchor.paragraphHash);
  const stage1: ScoredCandidate[] = [];
  for (const paragraph of hashHits) {
    for (const range of rangesInParagraph(paragraph, anchor.quote)) {
      const inParagraph = range.start - paragraph.start;
      let score = 0;
      if (paragraph.index === anchor.paragraphIndex) score += 1000;
      if (inParagraph === anchor.startInParagraph) score += 100;
      stage1.push({ range, score });
    }
  }
  if (stage1.length > 0) {
    if (hashHits.length > 1) {
      return {
        state: 'ambiguous',
        range: null,
        candidates: stage1.map((c) => c.range),
        reason: `存在 ${hashHits.length} 个内容相同的段落，需要人工裁决`,
      };
    }
    const exactCandidates = stage1.filter((c) => c.score >= 1100);
    if (exactCandidates.length === 1) {
      const exact = exactCandidates[0]!;
      return {
        state: 'exact',
        range: exact.range ?? null,
        candidates: [],
        reason: '原文段落与原文位置均未变化',
      };
    }
    if (stage1.length === 1) {
      const only = stage1[0]!;
      const sameParagraph = only.range.paragraphIndex === anchor.paragraphIndex;
      return {
        state: sameParagraph ? 'in-paragraph-shifted' : 'paragraph-shifted',
        range: only.range ?? null,
        candidates: [],
        reason: sameParagraph
          ? '同段落内文本位置发生移动'
          : '原段落移动到了新的位置（段落哈希一致）',
      };
    }
    return {
      state: 'ambiguous',
      range: null,
      candidates: stage1.map((c) => c.range),
      reason: `在 ${stage1.length} 个相同段落中都能找到该文本，需要人工裁决`,
    };
  }

  // —— 阶段 2：段落被编辑但仍在原位置附近且保留了引文 ——
  const nearby = doc.paragraphs.filter(
    (p) => Math.abs(p.index - anchor.paragraphIndex) <= 1,
  );
  const stage2: ResolvedRange[] = [];
  for (const paragraph of nearby) {
    stage2.push(...rangesInParagraph(paragraph, anchor.quote));
  }
  if (stage2.length === 1) {
    return {
      state: 'in-paragraph-shifted',
      range: stage2[0]!,
      candidates: [],
      reason: '所在段落经过编辑，但批注文本仍保留在相邻位置',
    };
  }
  if (stage2.length > 1) {
    return {
      state: 'ambiguous',
      range: null,
      candidates: stage2,
      reason: '相邻位置存在多个匹配，需要人工裁决',
    };
  }

  // —— 阶段 3：全文引文搜索，结合上下文消歧 ——
  const globalHits = findAll(docText, anchor.quote).map<ResolvedRange>((start) => {
    const host =
      doc.paragraphs.find((p) => start >= p.start && start < p.end) ??
      doc.paragraphs[doc.paragraphs.length - 1]!;
    return {
      start,
      end: start + anchor.quote.length,
      paragraphIndex: host.index,
    };
  });
  if (globalHits.length === 1) {
    return {
      state: 'relocated',
      range: globalHits[0]!,
      candidates: [],
      reason: '原文已在别处唯一出现，已自动重新定位',
    };
  }
  if (globalHits.length > 1) {
    const scored = globalHits.map((range) => ({
      range,
      score: contextScore(docText, anchor, range),
    }));
    const top = scored[0]!.score;
    const winners = scored.filter((c) => c.score === top);
    if (top > 0 && winners.length === 1) {
      return {
        state: 'relocated',
        range: winners[0]!.range,
        candidates: [],
        reason: '通过上下文匹配唯一确定了新位置',
      };
    }
    return {
      state: 'ambiguous',
      range: null,
      candidates: globalHits,
      reason: `全文存在 ${globalHits.length} 处相同文本且上下文无法区分，需要人工裁决`,
    };
  }

  // —— 阶段 4：引文彻底消失 ——
  return {
    state: 'orphan',
    range: null,
    candidates: [],
    reason: '被批注的文本已被删除，锚点失效',
  };
}

/**
 * 人工重新定位：用户在当前文档中选定新选区，重建锚点。
 * 保留锚点 id 与创建时间，替换引文与全部位置信息。
 */
export function reanchor(
  anchor: Anchor,
  docText: string,
  range: TextRange,
): Anchor {
  const fresh = createAnchor({ ...range, text: docText });
  return {
    ...fresh,
    id: anchor.id,
    createdAt: anchor.createdAt,
  };
}

export interface RelocationSuggestion {
  paragraphIndex: number;
  range: ResolvedRange;
  score: number;
  preview: string;
}

/**
 * 失效锚点的候选段落推荐（仅在用户主动点击时调用）。
 * 按相似度降序、段落序号升序，结果确定可重复。
 */
export function suggestRelocations(
  anchor: Anchor,
  docText: string,
  limit = 4,
): RelocationSuggestion[] {
  const doc = parseDocument(docText);
  return doc.paragraphs
    .map((p) => ({ paragraph: p, score: similarity(anchor.quote, p.text) }))
    .filter((c) => c.score >= 0.35 && c.paragraph.text.length > 0)
    .sort((a, b) => b.score - a.score || a.paragraph.index - b.paragraph.index)
    .slice(0, limit)
    .map((c) => ({
      paragraphIndex: c.paragraph.index,
      score: c.score,
      preview: c.paragraph.text,
      range: {
        start: c.paragraph.start,
        end: c.paragraph.end,
        paragraphIndex: c.paragraph.index,
      },
    }));
}
