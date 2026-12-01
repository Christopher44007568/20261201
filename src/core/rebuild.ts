import type {
  CorpusInputs,
  Issue,
  RebuildResult,
  RebuiltChapter,
  RebuiltFile,
  RebuiltParagraph,
  RebuiltSpan,
  RebuildStats,
} from './types.js';
import { ORPHAN_CHAPTER_ID } from './types.js';
import {
  assembleChapterTree,
  breakParentCycles,
  computeSubtreeCounts,
  flattenChapters,
} from './tree.js';

type ChapterMap = Map<string, RebuiltChapter>;

const MISSING_PREFIX = '__missing_';

function makeIssue(
  code: Issue['code'],
  severity: Issue['severity'],
  message: string,
  refs: Issue['refs'],
): Issue {
  return { code, severity, message, refs };
}

/**
 * 章节去重：保留首次出现的记录，重复 id 记录问题而非删除。
 * 引用缺失章节时创建占位章节，保证父引用始终可解析。
 */
function buildChapterMap(
  inputs: CorpusInputs,
  issues: Issue[],
): { chapterMap: ChapterMap; ensurePlaceholder: (missingId: string) => RebuiltChapter } {
  const chapterMap: ChapterMap = new Map();

  for (const input of inputs.chapters) {
    if (chapterMap.has(input.id)) {
      issues.push(
        makeIssue('DUPLICATE_CHAPTER_ID', 'warning', `章节 id ${input.id} 重复，保留首次出现的记录`, {
          chapterId: input.id,
        }),
      );
      continue;
    }
    chapterMap.set(input.id, {
      id: input.id,
      title: typeof input.title === 'string' && input.title ? input.title : input.id,
      parentId: input.parentId ? String(input.parentId) : null,
      order: Number.isFinite(input.order) ? Number(input.order) : 0,
      childIds: [],
      paragraphIds: [],
      subtreeParagraphCount: 0,
      isPlaceholder: false,
    });
  }

  const ensurePlaceholder = (missingId: string): RebuiltChapter => {
    const existing = chapterMap.get(missingId);
    if (existing) return existing;
    const placeholder: RebuiltChapter = {
      id: missingId,
      title: `（缺失章节）${missingId.startsWith(MISSING_PREFIX) ? missingId.slice(MISSING_PREFIX.length) : missingId}`,
      parentId: null,
      order: Number.MAX_SAFE_INTEGER,
      childIds: [],
      paragraphIds: [],
      subtreeParagraphCount: 0,
      isPlaceholder: true,
    };
    chapterMap.set(missingId, placeholder);
    return placeholder;
  };

  // 章节之间的悬空父引用：创建占位章节。
  for (const chapter of [...chapterMap.values()]) {
    if (chapter.parentId !== null && !chapterMap.has(chapter.parentId)) {
      const missingId = chapter.parentId;
      ensurePlaceholder(MISSING_PREFIX + missingId);
      issues.push(
        makeIssue('MISSING_CHAPTER', 'error', `章节 ${chapter.id} 的父章节 ${missingId} 不存在，已创建占位节点`, {
          chapterId: missingId,
        }),
      );
      chapter.parentId = MISSING_PREFIX + missingId;
    }
  }

  return { chapterMap, ensurePlaceholder };
}

function buildSpans(
  input: CorpusInputs['paragraphs'][number],
  fileIdSet: Set<string>,
  issues: Issue[],
): { spans: RebuiltSpan[]; fileIds: string[]; dangling: boolean } {
  const rawSpans = Array.isArray(input.spans) ? input.spans : [];
  const spanMap = new Map<string, RebuiltSpan>();

  const put = (fileId: string, start: number | null, end: number | null): void => {
    const known = fileIdSet.has(fileId);
    const previous = spanMap.get(fileId);
    if (previous) {
      previous.start = mergeBoundary(previous.start, start, Math.min);
      previous.end = mergeBoundary(previous.end, end, Math.max);
      previous.dangling = previous.dangling || !known;
      return;
    }
    spanMap.set(fileId, { fileId, start, end, dangling: !known });
  };

  for (const span of rawSpans) {
    if (!span || typeof span.fileId !== 'string' || span.fileId === '') continue;
    put(span.fileId, toNumberOrNull(span.start), toNumberOrNull(span.end));
  }

  if (typeof input.fileId === 'string' && input.fileId !== '' && !spanMap.has(input.fileId)) {
    put(input.fileId, null, null);
  }

  const spans = [...spanMap.values()];
  if (spans.length === 0) {
    issues.push(
      makeIssue('DANGLING_FILE_REF', 'info', `段落 ${input.id} 未关联任何文件`, {
        paragraphId: input.id,
      }),
    );
  }
  const dangling = spans.some((span) => span.dangling);
  for (const span of spans) {
    if (span.dangling) {
      issues.push(
        makeIssue(
          'DANGLING_FILE_REF',
          'error',
          `段落 ${input.id} 引用的文件 ${span.fileId} 不在文件清单中（保留引用，不自动删除）`,
          { paragraphId: input.id, fileId: span.fileId },
        ),
      );
    }
  }
  if (spans.length > 1) {
    issues.push(
      makeIssue('CROSS_FILE_SPAN', 'info', `段落 ${input.id} 跨 ${spans.length} 个文件，区间已按文件归并`, {
        paragraphId: input.id,
      }),
    );
  }
  return { spans, fileIds: spans.map((span) => span.fileId), dangling };
}

function mergeBoundary(
  current: number | null,
  incoming: number | null,
  pick: (a: number, b: number) => number,
): number | null {
  if (current === null) return incoming;
  if (incoming === null) return current;
  return pick(current, incoming);
}

function toNumberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * 重建分段树。核心不变量：
 * 1. 输出中的每个段落都恰好挂在一个存在的章节下（parent 唯一且可解析）；
 * 2. 悬空引用、重复哈希、缺失章节等问题只记录在 issues 中，不自动删除数据；
 * 3. 无章节归属的段落进入显式的孤儿桶章节（isPlaceholder）。
 */
export function rebuildCorpus(inputs: CorpusInputs, priorIssues: Issue[] = []): RebuildResult {
  const issues: Issue[] = [...priorIssues];
  const { chapterMap, ensurePlaceholder } = buildChapterMap(inputs, issues);
  const fileIdSet = new Set(inputs.files.map((file) => file.id));

  // 孤儿桶：所有悬空章节引用的统一兜底父节点。
  ensureOrphanBucket(chapterMap);

  const paragraphMap = new Map<string, RebuiltParagraph>();
  const hashOwners = new Map<string, string[]>();
  let orphanCount = 0;
  let danglingCount = 0;
  let crossFileCount = 0;

  for (const input of inputs.paragraphs) {
    if (paragraphMap.has(input.id)) {
      issues.push(
        makeIssue('DUPLICATE_PARAGRAPH_ID', 'warning', `段落 id ${input.id} 重复，保留首次出现的记录`, {
          paragraphId: input.id,
        }),
      );
      continue;
    }

    let chapterId: string;
    const declared = input.chapterId ? String(input.chapterId) : null;
    if (declared === null) {
      chapterId = ORPHAN_CHAPTER_ID;
      orphanCount += 1;
      issues.push(
        makeIssue('ORPHAN_PARAGRAPH', 'warning', `段落 ${input.id} 未声明章节，已归入孤儿桶`, {
          paragraphId: input.id,
        }),
      );
    } else if (chapterMap.has(declared)) {
      chapterId = declared;
    } else {
      chapterId = MISSING_PREFIX + declared;
      ensurePlaceholder(chapterId);
      orphanCount += 1;
      issues.push(
        makeIssue('MISSING_CHAPTER', 'error', `段落 ${input.id} 引用的章节 ${declared} 不存在，已挂到占位章节`, {
          paragraphId: input.id,
          chapterId: declared,
        }),
      );
    }

    const { spans, fileIds, dangling } = buildSpans(input, fileIdSet, issues);
    if (dangling) danglingCount += 1;
    if (fileIds.length > 1) crossFileCount += 1;

    const hash = typeof input.hash === 'string' && input.hash !== '' ? input.hash : null;
    if (hash) {
      const owners = hashOwners.get(hash);
      if (owners) owners.push(input.id);
      else hashOwners.set(hash, [input.id]);
    }

    paragraphMap.set(input.id, {
      id: input.id,
      chapterId,
      order: Number.isFinite(input.order) ? Number(input.order) : paragraphMap.size,
      hash,
      text: typeof input.text === 'string' ? input.text : '',
      fileIds,
      spans,
      duplicateHash: false,
      dangling,
      raw: { ...input },
    });
  }

  // 重复哈希：标记全部相关段落并逐组列出，不删除任何段落。
  let duplicateHashGroupCount = 0;
  for (const [hash, owners] of hashOwners) {
    if (owners.length < 2) continue;
    duplicateHashGroupCount += 1;
    for (const ownerId of owners) {
      paragraphMap.get(ownerId)!.duplicateHash = true;
    }
    issues.push(
      makeIssue('DUPLICATE_HASH', 'warning', `哈希 ${hash} 被 ${owners.length} 个段落重复引用：${owners.join(', ')}`, {
        hash,
        extra: owners.join(','),
      }),
    );
  }

  // 段落挂到章节并排序。
  const idComparator = (a: string, b: string): number => a.localeCompare(b);
  for (const paragraph of paragraphMap.values()) {
    chapterMap.get(paragraph.chapterId)!.paragraphIds.push(paragraph.id);
  }
  for (const chapter of chapterMap.values()) {
    const orderById = new Map(
      [...chapter.paragraphIds].map((id) => [id, paragraphMap.get(id)!.order]),
    );
    chapter.paragraphIds.sort((a, b) => {
      const orderDiff = orderById.get(a)! - orderById.get(b)!;
      return orderDiff !== 0 ? orderDiff : idComparator(a, b);
    });
  }

  breakParentCycles(chapterMap, issues);
  const rootChapterIds = assembleChapterTree(chapterMap);
  computeSubtreeCounts(chapterMap, rootChapterIds);
  const chapters = flattenChapters(chapterMap, rootChapterIds);

  for (const chapter of chapterMap.values()) {
    if (!chapter.isPlaceholder && chapter.subtreeParagraphCount === 0) {
      issues.push(
        makeIssue('EMPTY_CHAPTER', 'info', `章节 ${chapter.id} 子树内没有任何段落`, {
          chapterId: chapter.id,
        }),
      );
    }
  }

  const paragraphs = [...paragraphMap.values()].sort((a, b) => idComparator(a.id, b.id));
  const files = buildFiles(inputs, paragraphMap, issues);
  const stats = buildStats({
    chapterCount: chapterMap.size,
    paragraphCount: paragraphMap.size,
    fileCount: files.length,
    placeholderChapterCount: [...chapterMap.values()].filter((chapter) => chapter.isPlaceholder).length,
    orphanCount,
    danglingCount,
    duplicateHashGroupCount,
    crossFileCount,
    issues,
  });

  return {
    generatedAt: new Date().toISOString(),
    rootChapterIds,
    chapters,
    paragraphs,
    files,
    issues,
    stats,
  };
}

function ensureOrphanBucket(chapterMap: ChapterMap): void {
  if (chapterMap.has(ORPHAN_CHAPTER_ID)) return;
  chapterMap.set(ORPHAN_CHAPTER_ID, {
    id: ORPHAN_CHAPTER_ID,
    title: '（孤儿段落桶）未声明章节的段落',
    parentId: null,
    order: Number.MAX_SAFE_INTEGER,
    childIds: [],
    paragraphIds: [],
    subtreeParagraphCount: 0,
    isPlaceholder: true,
  });
}

function buildFiles(
  inputs: CorpusInputs,
  paragraphMap: Map<string, RebuiltParagraph>,
  issues: Issue[],
): RebuiltFile[] {
  const referenceMap = new Map<string, string[]>();
  for (const paragraph of paragraphMap.values()) {
    for (const fileId of paragraph.fileIds) {
      const list = referenceMap.get(fileId);
      if (list) list.push(paragraph.id);
      else referenceMap.set(fileId, [paragraph.id]);
    }
  }

  const rebuilt: RebuiltFile[] = [];
  const knownIds = new Set<string>();
  for (const file of inputs.files) {
    knownIds.add(file.id);
    rebuilt.push({
      id: file.id,
      path: typeof file.path === 'string' ? file.path : file.name ?? file.id,
      size: typeof file.size === 'number' ? file.size : null,
      hash: typeof file.hash === 'string' ? file.hash : null,
      referencedBy: (referenceMap.get(file.id) ?? []).slice().sort((a, b) => a.localeCompare(b)),
    });
  }

  // 清单中不存在、却被段落引用的文件：作为悬空文件条目保留并列出。
  for (const [fileId, referencedBy] of referenceMap) {
    if (knownIds.has(fileId)) continue;
    rebuilt.push({
      id: fileId,
      path: `（悬空文件）${fileId}`,
      size: null,
      hash: null,
      referencedBy: referencedBy.slice().sort((a, b) => a.localeCompare(b)),
    });
  }

  for (const file of rebuilt) {
    if (file.referencedBy.length === 0) {
      issues.push(
        makeIssue('UNUSED_FILE', 'info', `文件 ${file.id} 未被任何段落引用`, { fileId: file.id }),
      );
    }
  }

  return rebuilt.sort((a, b) => a.id.localeCompare(b.id));
}

function buildStats(input: {
  chapterCount: number;
  paragraphCount: number;
  fileCount: number;
  placeholderChapterCount: number;
  orphanCount: number;
  danglingCount: number;
  duplicateHashGroupCount: number;
  crossFileCount: number;
  issues: Issue[];
}): RebuildStats {
  return {
    chapterCount: input.chapterCount,
    paragraphCount: input.paragraphCount,
    fileCount: input.fileCount,
    placeholderChapterCount: input.placeholderChapterCount,
    orphanParagraphCount: input.orphanCount,
    danglingParagraphCount: input.danglingCount,
    duplicateHashGroupCount: input.duplicateHashGroupCount,
    crossFileParagraphCount: input.crossFileCount,
    issueCount: input.issues.length,
    errorCount: input.issues.filter((issue) => issue.severity === 'error').length,
    warningCount: input.issues.filter((issue) => issue.severity === 'warning').length,
  };
}
