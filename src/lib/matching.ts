import type {
  Annotation,
  DocDocument,
  MatchSuggestion,
  MatchType,
  TextAnchor,
} from './types';
import { createAnchor } from './anchor';
import {
  buildNormalizedMapping,
  buildParagraphOffsets,
  compactText,
  cosineSimilarity,
  indexOfAll,
  lcsSimilarity,
  paragraphFingerprint,
  type ParagraphOffset,
} from './textUtils';

/** 低于该综合置信度的候选不予采纳，批注保留为失效 */
export const CONFIDENCE_THRESHOLD = 0.45;

interface Candidate {
  paragraphOffset: ParagraphOffset;
  /** 候选选区在段落内的起止 */
  localStart: number;
  localEnd: number;
  matchType: MatchType;
  quoteScore: number;
  paragraphScore: number;
  contextScore: number;
  confidence: number;
  reasons: string[];
}

/** 上下文片段与候选段落相邻文本的相似度 */
function scoreContext(
  paragraphText: string,
  localStart: number,
  localEnd: number,
  contextBefore: string,
  contextAfter: string,
): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let hits = 0;
  let total = 0;

  const beforeCompact = compactText(contextBefore).slice(-40);
  if (beforeCompact.length > 0) {
    total += 1;
    const windowText = compactText(
      paragraphText.slice(Math.max(0, localStart - 60), localStart),
    );
    if (windowText.includes(beforeCompact.slice(-12))) {
      hits += 1;
      reasons.push('前文上下文吻合');
    } else {
      const similarity = lcsSimilarity(beforeCompact, windowText);
      if (similarity >= 0.6) {
        hits += 0.7;
        reasons.push('前文上下文近似');
      }
    }
  }

  const afterCompact = compactText(contextAfter).slice(0, 40);
  if (afterCompact.length > 0) {
    total += 1;
    const windowText = compactText(
      paragraphText.slice(localEnd, localEnd + 60),
    );
    if (windowText.includes(afterCompact.slice(0, 12))) {
      hits += 1;
      reasons.push('后文上下文吻合');
    } else {
      const similarity = lcsSimilarity(afterCompact, windowText);
      if (similarity >= 0.6) {
        hits += 0.7;
        reasons.push('后文上下文近似');
      }
    }
  }

  return { score: total === 0 ? 0 : hits / total, reasons };
}

function toAnchor(
  doc: DocDocument,
  paragraphOffset: ParagraphOffset,
  localStart: number,
  localEnd: number,
): TextAnchor | null {
  return createAnchor(doc, {
    start: paragraphOffset.start + localStart,
    end: paragraphOffset.start + localEnd,
  });
}

/** 精确引用匹配：逐段寻找全部出现位置，返回段落内原始偏移 */
function findExactCandidates(
  doc: DocDocument,
  annotation: Annotation,
): Candidate[] {
  const quote = annotation.quote;
  if (!quote) return [];
  const offsets = buildParagraphOffsets(doc);
  const candidates: Candidate[] = [];

  for (const paragraphOffset of offsets) {
    const paragraphText = paragraphOffset.paragraph.text;
    const positions = indexOfAll(paragraphText, quote);
    for (const localStart of positions) {
      const localEnd = localStart + quote.length;
      const context = scoreContext(
        paragraphText,
        localStart,
        localEnd,
        annotation.contextBefore,
        annotation.contextAfter,
      );
      candidates.push({
        paragraphOffset,
        localStart,
        localEnd,
        matchType: 'exact',
        quoteScore: 1,
        paragraphScore: 0,
        contextScore: context.score,
        confidence: 0,
        reasons: ['引用文本完全一致', ...context.reasons],
      });
    }
  }
  return candidates;
}

/** 归一化匹配：忽略空白与标点形态差异，借助映射还原原始偏移 */
function findNormalizedCandidates(
  doc: DocDocument,
  annotation: Annotation,
): Candidate[] {
  const quoteMapping = buildNormalizedMapping(annotation.quote);
  const quoteNorm = quoteMapping.normalized;
  if (quoteNorm.length < 2) return [];
  const offsets = buildParagraphOffsets(doc);
  const candidates: Candidate[] = [];

  for (const paragraphOffset of offsets) {
    const paragraphText = paragraphOffset.paragraph.text;
    const mapping = buildNormalizedMapping(paragraphText);
    const positions = indexOfAll(mapping.normalized, quoteNorm);
    for (const normStart of positions) {
      const normEnd = normStart + quoteNorm.length - 1;
      const localStart = mapping.mapToOriginal[normStart];
      const localEnd = mapping.mapToOriginal[normEnd] + 1;
      const context = scoreContext(
        paragraphText,
        localStart,
        localEnd,
        annotation.contextBefore,
        annotation.contextAfter,
      );
      candidates.push({
        paragraphOffset,
        localStart,
        localEnd,
        matchType: 'normalized',
        quoteScore: 0.95,
        paragraphScore: 0,
        contextScore: context.score,
        confidence: 0,
        reasons: ['引用文本归一化后完全一致', ...context.reasons],
      });
    }
  }
  return candidates;
}

/**
 * 模糊匹配：引用文本在新版中发生局部增删改时，
 * 在指纹最接近的段落内用滑动窗口寻找 LCS 亲缘度最高的子串。
 */
function findFuzzyCandidates(
  doc: DocDocument,
  annotation: Annotation,
): Candidate[] {
  const quoteCompact = compactText(annotation.quote);
  if (quoteCompact.length < 4) return [];
  const quoteFingerprint = paragraphFingerprint(annotation.quote);
  const offsets = buildParagraphOffsets(doc);

  const ranked = offsets
    .map((paragraphOffset) => {
      const paragraphScore = cosineSimilarity(
        quoteFingerprint,
        paragraphFingerprint(paragraphOffset.paragraph.text),
      );
      return { paragraphOffset, paragraphScore };
    })
    .filter((item) => item.paragraphScore >= 0.25)
    .sort((a, b) => b.paragraphScore - a.paragraphScore)
    .slice(0, 4);

  const candidates: Candidate[] = [];
  for (const { paragraphOffset, paragraphScore } of ranked) {
    const paragraphText = paragraphOffset.paragraph.text;
    const compact = compactText(paragraphText);
    if (compact.length < 4) continue;

    const best = alignByLcs(quoteCompact, compact);
    if (!best || best.score < 0.55) continue;

    const localStart = mapCompactToOriginal(paragraphText, best.start);
    const localEnd =
      mapCompactToOriginal(paragraphText, Math.max(best.start, best.end - 1)) +
      1;
    if (localEnd <= localStart) continue;

    const context = scoreContext(
      paragraphText,
      localStart,
      localEnd,
      annotation.contextBefore,
      annotation.contextAfter,
    );
    const reasons = [`段落指纹相似度 ${(paragraphScore * 100).toFixed(0)}%`];
    reasons.push(`引用模糊相似度 ${(best.score * 100).toFixed(0)}%`);
    reasons.push(...context.reasons);

    candidates.push({
      paragraphOffset,
      localStart,
      localEnd,
      matchType: 'fuzzy',
      quoteScore: best.score,
      paragraphScore,
      contextScore: context.score,
      confidence: 0,
      reasons,
    });
  }
  return candidates;
}

/** 紧凑串偏移 -> 原段落串偏移（逐字符扫描） */
function mapCompactToOriginal(original: string, compactIndex: number): number {
  let seen = 0;
  for (let i = 0; i < original.length; i += 1) {
    const char = original[i];
    if (/\s/.test(char)) continue;
    if (seen === compactIndex) return i;
    seen += 1;
  }
  return original.length - 1;
}

interface LcsAlignment {
  start: number;
  end: number;
  score: number;
}

/**
 * 在 haystack 中用 LCS 对齐 needle：
 * DP 记录公共子序列长度，回溯出 haystack 上覆盖该子序列的最小区间。
 * 这样插入的字符（如“、可靠的”）也会被包含在选区内。
 */
function alignByLcs(
  needle: string,
  haystack: string,
): LcsAlignment | null {
  const rows = needle.length + 1;
  const cols = haystack.length + 1;
  const dp: number[][] = Array.from({ length: rows }, () =>
    new Array<number>(cols).fill(0),
  );

  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      if (needle[i - 1] === haystack[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const lcs = dp[needle.length][haystack.length];
  if (lcs === 0) return null;

  let i = needle.length;
  let j = haystack.length;
  let end = -1;
  while (i > 0 && j > 0) {
    if (needle[i - 1] === haystack[j - 1]) {
      if (end === -1) end = j;
      i -= 1;
      j -= 1;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      i -= 1;
    } else {
      j -= 1;
    }
  }
  const start = j;
  const windowLength = end - start;
  const score = (2 * lcs) / (needle.length + windowLength);
  return { start, end, score };
}

/** 综合置信度：引用匹配为主，段落指纹与上下文为辅 */
function combineConfidence(candidate: Candidate): number {
  const confidence =
    candidate.quoteScore * 0.65 +
    candidate.paragraphScore * 0.15 +
    candidate.contextScore * 0.2;
  return Math.min(1, confidence);
}

/**
 * 为单条旧批注推断新文档中的目标锚点。
 * 优先精确匹配，其次归一化匹配，最后模糊匹配；
 * 同级别多个候选时按置信度排序，靠上下文消歧。
 */
export function suggestMatch(
  oldDoc: DocDocument,
  newDoc: DocDocument,
  annotation: Annotation,
): MatchSuggestion {
  void oldDoc;
  const exact = findExactCandidates(newDoc, annotation);
  const normalized = findNormalizedCandidates(newDoc, annotation);
  const fuzzy = findFuzzyCandidates(newDoc, annotation);
  const tiers: Array<Candidate[] | undefined> = [exact, normalized, fuzzy];
  const all = tiers.flatMap((tier) => tier ?? []);

  if (all.length === 0) {
    return {
      annotationId: annotation.id,
      matchType: 'none',
      confidence: 0,
      anchor: null,
      paragraphId: null,
      reasons: ['新文档中未找到任何可信候选，批注将保留为失效状态'],
    };
  }

  for (const candidate of all) {
    candidate.confidence = combineConfidence(candidate);
  }
  const rankTier = (tier: Candidate[] | undefined): Candidate | null => {
    if (!tier || tier.length === 0) return null;
    return [...tier].sort((a, b) => b.confidence - a.confidence)[0];
  };
  const best =
    rankTier(exact) ?? rankTier(normalized) ?? rankTier(fuzzy);
  if (!best) {
    return {
      annotationId: annotation.id,
      matchType: 'none',
      confidence: 0,
      anchor: null,
      paragraphId: null,
      reasons: ['新文档中未找到任何可信候选，批注将保留为失效状态'],
    };
  }
  const anchor = toAnchor(
    newDoc,
    best.paragraphOffset,
    best.localStart,
    best.localEnd,
  );

  if (!anchor || best.confidence < CONFIDENCE_THRESHOLD) {
    return {
      annotationId: annotation.id,
      matchType: 'none',
      confidence: best?.confidence ?? 0,
      anchor: null,
      paragraphId: null,
      reasons: [
        ...best.reasons,
        `综合置信度低于阈值 ${(CONFIDENCE_THRESHOLD * 100).toFixed(0)}%，保留为失效批注`,
      ],
    };
  }

  const duplicateCount = all.filter(
    (candidate) =>
      candidate.matchType === best.matchType &&
      candidate.paragraphOffset.paragraph.id ===
        best.paragraphOffset.paragraph.id,
  ).length;
  const reasons = [...best.reasons];
  if (duplicateCount > 1) reasons.push(`同段落存在 ${duplicateCount} 处候选，已按上下文择优`);

  return {
    annotationId: annotation.id,
    matchType: best.matchType,
    confidence: best.confidence,
    anchor,
    paragraphId: best.paragraphOffset.paragraph.id,
    reasons,
  };
}

/** 批量生成建议 */
export function suggestAll(
  oldDoc: DocDocument,
  newDoc: DocDocument,
  annotations: Annotation[],
): MatchSuggestion[] {
  return annotations.map((annotation) =>
    suggestMatch(oldDoc, newDoc, annotation),
  );
}
