import { describe, expect, it } from 'vitest';
import { loadInputs, safeParseJson } from '../src/core/loader';
import { rebuildCorpus } from '../src/core/rebuild';
import { buildIndex } from '../src/core/export';
import { ORPHAN_CHAPTER_ID, type Issue } from '../src/core/types';

describe('边界场景', () => {
  it('三类来源全部为空时仍可重建，且只含空孤儿桶', () => {
    const { inputs, issues } = loadInputs({});
    const result = rebuildCorpus(inputs, issues);
    expect(result.paragraphs).toHaveLength(0);
    expect(result.chapters.map((chapter) => chapter.id)).toEqual([ORPHAN_CHAPTER_ID]);
    expect(result.rootChapterIds).toEqual([ORPHAN_CHAPTER_ID]);
    const index = buildIndex(result);
    expect(index.paragraphIndex).toEqual({});
  });

  it('损坏的 JSON 文本产生 PARSE_ERROR 而不是抛异常', () => {
    const issues: Issue[] = [];
    expect(safeParseJson('{ "chapters": [ ', 'chapters.json', issues)).toBeUndefined();
    expect(issues[0].code).toBe('PARSE_ERROR');
  });

  it('包装键与裸数组混用可以正确合并', () => {
    const { inputs } = loadInputs({
      chaptersRaw: { chapterList: [{ id: 'c1' }, { id: 'c2', parentId: 'c1' }] },
      paragraphsRaw: {
        paragraphIndex: [
          { id: 'p1', chapterId: 'c1', hash: 'same', text: '甲' },
          { id: 'p2', chapterId: 'c2', hash: 'same', text: '乙' },
        ],
      },
      filesRaw: [{ id: 'f1' }],
    });
    const result = rebuildCorpus(inputs);
    expect(result.stats.paragraphCount).toBe(2);
    expect(result.stats.duplicateHashGroupCount).toBe(1);
    // 每个段落恰好一个父章节。
    expect(new Set(result.paragraphs.map((paragraph) => paragraph.id)).size).toBe(2);
    for (const paragraph of result.paragraphs) {
      expect(result.chapters.some((chapter) => chapter.id === paragraph.chapterId)).toBe(true);
    }
  });

  it('同一段落多个 span 指向同一文件时区间被合并', () => {
    const { inputs } = loadInputs({
      chaptersRaw: [{ id: 'c1' }],
      paragraphsRaw: [
        {
          id: 'p1',
          chapterId: 'c1',
          spans: [
            { fileId: 'f1', start: 10, end: 20 },
            { fileId: 'f1', start: 5, end: 15 },
          ],
        },
      ],
      filesRaw: [{ id: 'f1' }],
    });
    const result = rebuildCorpus(inputs);
    const paragraph = result.paragraphs[0];
    expect(paragraph.spans).toHaveLength(1);
    expect(paragraph.spans[0]).toMatchObject({ fileId: 'f1', start: 5, end: 20, dangling: false });
  });
});
