import { describe, expect, it } from 'vitest';
import { createDocumentIndex } from './indexer';
import { createReorderPreview } from './reorder';

describe('reorder preview', () => {
  const text = `# 第一章

参考 [[#第二章|第二章]]。

# 第二章

第二章正文。

## 空章节

# 第三章

参考 [第三章](#第三章)。
`;

  it('previews every visible change without mutating the document', () => {
    const before = createDocumentIndex({ text });
    const orderedChapterIds = [before.chapterIds[1], before.chapterIds[0], before.chapterIds[2]];
    const preview = createReorderPreview(before, orderedChapterIds);

    expect(before.text).toBe(text);
    expect(preview.afterText.startsWith('# 第二章')).toBe(true);
    expect(preview.after.chapters.map((chapter) => chapter.title)).toEqual([
      '第二章',
      '第一章',
      '第三章'
    ]);
    expect(preview.tocChanges.some((change) => change.changed)).toBe(true);
    expect(preview.referenceChanges.length).toBe(2);
    expect(preview.referenceChanges.some((change) => change.changed)).toBe(true);
    expect(preview.accessibilityChanges.length).toBeGreaterThan(0);
    expect(preview.after.byId['第二章'].number).toBe('1');
    expect(preview.after.byId['第一章'].number).toBe('2');
  });

  it('rejects incomplete or duplicated chapter orders', () => {
    const before = createDocumentIndex({ text });

    expect(() => createReorderPreview(before, [before.chapterIds[0]])).toThrow();
    expect(() =>
      createReorderPreview(before, [
        before.chapterIds[0],
        before.chapterIds[0],
        before.chapterIds[2]
      ])
    ).toThrow();
  });

  it('keeps heading ids stable across multiple chapter permutations', () => {
    const before = createDocumentIndex({ text });
    const originalIds = new Set(before.headings.map((heading) => heading.id));
    const permutations = [
      [1, 0, 2],
      [2, 1, 0],
      [0, 2, 1]
    ];

    for (const permutation of permutations) {
      const order = permutation.map((index) => before.chapterIds[index]);
      const preview = createReorderPreview(before, order);
      expect(new Set(preview.after.headings.map((heading) => heading.id))).toEqual(
        originalIds
      );
    }
  });
});
