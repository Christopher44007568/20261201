import type { CorpusIndex, RebuildResult } from './types.js';

/** 构建新的扁平段落索引：paragraphId -> 唯一父章节 id。 */
export function buildIndex(result: RebuildResult): CorpusIndex {
  const paragraphIndex: Record<string, string> = {};
  for (const paragraph of result.paragraphs) {
    paragraphIndex[paragraph.id] = paragraph.chapterId;
  }
  return {
    schemaVersion: 1,
    generatedAt: result.generatedAt,
    stats: result.stats,
    rootChapterIds: result.rootChapterIds,
    chapters: result.chapters,
    paragraphIndex,
    paragraphs: result.paragraphs,
    files: result.files,
    issues: result.issues,
  };
}

/** 先序嵌套的分段树视图，便于人工核对父子关系。 */
export interface TreeChapterNode {
  id: string;
  title: string;
  parentId: string | null;
  isPlaceholder: boolean;
  subtreeParagraphCount: number;
  paragraphIds: string[];
  children: TreeChapterNode[];
}

export function buildTreeView(result: RebuildResult): TreeChapterNode[] {
  const chapterMap = new Map(result.chapters.map((chapter) => [chapter.id, chapter]));
  const walk = (id: string): TreeChapterNode => {
    const chapter = chapterMap.get(id)!;
    return {
      id: chapter.id,
      title: chapter.title,
      parentId: chapter.parentId,
      isPlaceholder: chapter.isPlaceholder,
      subtreeParagraphCount: chapter.subtreeParagraphCount,
      paragraphIds: chapter.paragraphIds,
      children: chapter.childIds.map(walk),
    };
  };
  return result.rootChapterIds.map(walk);
}

export function downloadJson(filename: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
