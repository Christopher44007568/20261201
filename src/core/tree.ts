import type { Issue, RebuiltChapter } from './types.js';

type MutableChapterMap = Map<string, RebuiltChapter>;

/**
 * 检测并断开章节父链中的环。
 * 采用三色 DFS：遇到处于当前访问栈上的节点即为环，
 * 将环上最后一条 parent 边置空并记录问题（数据保留，不删除章节）。
 * 返回被断开过的 parentId 变更。
 */
export function breakParentCycles(
  chapterMap: MutableChapterMap,
  issues: Issue[],
): void {
  const state = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];

  const visit = (id: string): void => {
    const mark = state.get(id) ?? 0;
    if (mark === 1) {
      const chapter = chapterMap.get(id);
      if (chapter && chapter.parentId !== null) {
        issues.push({
          code: 'CHAPTER_CYCLE',
          severity: 'error',
          message: `章节 ${id} 的父链存在环（${[...stack, id].join(' -> ')}），已断开其父引用`,
          refs: { chapterId: id },
        });
        chapter.parentId = null;
      }
      return;
    }
    if (mark === 2) return;
    state.set(id, 1);
    stack.push(id);
    const chapter = chapterMap.get(id);
    if (chapter && chapter.parentId) {
      if (chapterMap.has(chapter.parentId)) {
        visit(chapter.parentId);
      }
    }
    stack.pop();
    state.set(id, 2);
  };

  for (const id of chapterMap.keys()) {
    if ((state.get(id) ?? 0) === 0) {
      visit(id);
    }
  }
}

/**
 * 构建 parentId -> 子章节列表，并按 order、title、id 稳定排序。
 * 同时收集根章节（parentId 为空或指向不存在节点——后者理论上已被兜底处理）。
 */
export function assembleChapterTree(chapterMap: MutableChapterMap): string[] {
  const roots: string[] = [];
  for (const chapter of chapterMap.values()) {
    chapter.childIds = [];
    if (chapter.parentId === null || !chapterMap.has(chapter.parentId)) {
      roots.push(chapter.id);
    } else {
      chapterMap.get(chapter.parentId)!.childIds.push(chapter.id);
    }
  }
  const comparator = (a: string, b: string): number => {
    const ca = chapterMap.get(a)!;
    const cb = chapterMap.get(b)!;
    if (ca.order !== cb.order) return ca.order - cb.order;
    const titleCmp = ca.title.localeCompare(cb.title, 'zh-Hans-CN');
    if (titleCmp !== 0) return titleCmp;
    return a.localeCompare(b);
  };
  for (const chapter of chapterMap.values()) {
    chapter.childIds.sort(comparator);
  }
  roots.sort(comparator);
  return roots;
}

/** 后序遍历累加每个章节子树的段落总数（含直属段落）。 */
export function computeSubtreeCounts(chapterMap: MutableChapterMap, rootIds: string[]): void {
  const walk = (id: string): number => {
    const chapter = chapterMap.get(id)!;
    let total = chapter.paragraphIds.length;
    for (const childId of chapter.childIds) {
      total += walk(childId);
    }
    chapter.subtreeParagraphCount = total;
    return total;
  };
  for (const rootId of rootIds) {
    walk(rootId);
  }
}

/** 按树的先序生成扁平化章节列表，便于导出与渲染。 */
export function flattenChapters(chapterMap: MutableChapterMap, rootIds: string[]): RebuiltChapter[] {
  const flattened: RebuiltChapter[] = [];
  const walk = (id: string, depth: number): void => {
    const chapter = chapterMap.get(id)!;
    flattened.push({ ...chapter });
    for (const childId of chapter.childIds) {
      walk(childId, depth + 1);
    }
  };
  for (const rootId of rootIds) {
    walk(rootId, 0);
  }
  return flattened;
}
