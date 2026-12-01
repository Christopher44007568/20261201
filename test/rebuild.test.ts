import { describe, expect, it } from 'vitest';
import { loadInputs } from '../src/core/loader';
import { rebuildCorpus } from '../src/core/rebuild';
import { buildIndex, buildTreeView } from '../src/core/export';
import { generateSampleInputs } from '../src/core/sample';
import { ORPHAN_CHAPTER_ID } from '../src/core/types';

function rebuild(raw: ReturnType<typeof generateSampleInputs>) {
  const { inputs, issues } = loadInputs({
    chaptersRaw: raw.chapters,
    paragraphsRaw: raw.paragraphs,
    filesRaw: raw.files,
  });
  return rebuildCorpus(inputs, issues);
}

describe('rebuildCorpus 结构不变量', () => {
  it('每个段落恰好拥有一个存在的父章节', () => {
    const result = rebuild(generateSampleInputs());
    const chapterIds = new Set(result.chapters.map((chapter) => chapter.id));

    for (const paragraph of result.paragraphs) {
      expect(chapterIds.has(paragraph.chapterId)).toBe(true);
    }

    const ownership = new Map<string, Set<string>>();
    for (const chapter of result.chapters) {
      for (const paragraphId of chapter.paragraphIds) {
        if (!ownership.has(paragraphId)) ownership.set(paragraphId, new Set());
        ownership.get(paragraphId)!.add(chapter.id);
      }
    }
    for (const paragraph of result.paragraphs) {
      expect(ownership.get(paragraph.id)?.size).toBe(1);
    }
    expect(ownership.size).toBe(result.paragraphs.length);
  });

  it('导出的 paragraphIndex 与段落父章节完全一致', () => {
    const result = rebuild(generateSampleInputs());
    const index = buildIndex(result);
    for (const paragraph of result.paragraphs) {
      expect(index.paragraphIndex[paragraph.id]).toBe(paragraph.chapterId);
    }
    expect(Object.keys(index.paragraphIndex).length).toBe(result.paragraphs.length);
  });

  it('悬空引用被列出而不是自动删除', () => {
    const result = rebuild(generateSampleInputs());
    const danglingIssues = result.issues.filter((issue) => issue.code === 'DANGLING_FILE_REF');
    expect(danglingIssues.some((issue) => issue.refs.fileId === 'f-999')).toBe(true);

    const paragraph = result.paragraphs.find((item) => item.id === 'p-0005')!;
    expect(paragraph.dangling).toBe(true);
    expect(paragraph.fileIds).toContain('f-999');
    expect(result.files.some((file) => file.id === 'f-999')).toBe(true);
  });

  it('缺失章节生成占位节点，孤儿段落进入孤儿桶或缺失章节占位', () => {
    const result = rebuild(generateSampleInputs());
    const placeholders = result.chapters.filter((chapter) => chapter.isPlaceholder);
    expect(placeholders.some((chapter) => chapter.id === ORPHAN_CHAPTER_ID)).toBe(true);
    expect(placeholders.some((chapter) => chapter.id === '__missing_ch-ghost')).toBe(true);

    const orphan = result.paragraphs.find((item) => item.id === 'p-0007')!;
    expect(orphan.chapterId).toBe(ORPHAN_CHAPTER_ID);

    const ghost = result.paragraphs.find((item) => item.id === 'p-0006')!;
    expect(ghost.chapterId).toBe('__missing_ch-ghost');

    expect(result.issues.some((issue) => issue.code === 'MISSING_CHAPTER')).toBe(true);
  });

  it('重复哈希被标记并逐组列出，且不删除段落', () => {
    const result = rebuild(generateSampleInputs());
    const hashIssues = result.issues.filter((issue) => issue.code === 'DUPLICATE_HASH');
    expect(hashIssues).toHaveLength(1);
    expect(hashIssues[0].refs.hash).toBe('h-beta');

    const p2 = result.paragraphs.find((item) => item.id === 'p-0002')!;
    const p3 = result.paragraphs.find((item) => item.id === 'p-0003')!;
    expect(p2.duplicateHash && p3.duplicateHash).toBe(true);
    expect(result.stats.paragraphCount).toBe(7);
  });

  it('跨文件段落合并为同一节点的多个区间', () => {
    const result = rebuild(generateSampleInputs());
    const paragraph = result.paragraphs.find((item) => item.id === 'p-0004')!;
    expect(paragraph.fileIds).toEqual(['f-001', 'f-002']);
    expect(paragraph.spans).toHaveLength(2);
    expect(paragraph.spans[0]).toMatchObject({ fileId: 'f-001', start: 120, end: 340 });
    expect(result.issues.some((issue) => issue.code === 'CROSS_FILE_SPAN')).toBe(true);
  });

  it('章节环被检测并断开，树仍可完整展开', () => {
    const result = rebuild(generateSampleInputs());
    expect(result.issues.some((issue) => issue.code === 'CHAPTER_CYCLE')).toBe(true);
    const tree = buildTreeView(result);
    const ids = new Set<string>();
    const walk = (nodes: typeof tree): void => {
      for (const node of nodes) {
        expect(ids.has(node.id)).toBe(false);
        ids.add(node.id);
        walk(node.children);
      }
    };
    walk(tree);
    expect(ids.size).toBe(result.chapters.length);
  });

  it('子树段落计数等于章节 paragraphIds 与全部后代之和', () => {
    const result = rebuild(generateSampleInputs());
    const index = buildIndex(result);
    for (const chapter of index.chapters) {
      let expected = chapter.paragraphIds.length;
      for (const childId of chapter.childIds) {
        expected += index.chapters.find((item) => item.id === childId)!.subtreeParagraphCount;
      }
      expect(chapter.subtreeParagraphCount).toBe(expected);
    }
  });
});
