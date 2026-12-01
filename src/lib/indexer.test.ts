import { describe, expect, it } from 'vitest';
import { createDocumentIndex } from './indexer';
import { createStressDocument } from './sample';

describe('document index', () => {
  it('assigns deterministic unique anchors to duplicate headings', () => {
    const text = `# 手册

## 检查

第一部分的检查内容。

## 检查

第二部分的检查内容。
`;
    const first = createDocumentIndex({ text });
    const second = createDocumentIndex({ text });
    const ids = first.headings.map((heading) => heading.id);

    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(second.headings.map((heading) => heading.id));
    expect(ids[1]).not.toBe(ids[2]);
    expect(first.byId[ids[1]].title).toBe('检查');
    expect(first.byId[ids[2]].title).toBe('检查');
  });

  it('keeps duplicate anchors stable when chapters are reordered', () => {
    const firstChapter = `# 第一章

## 检查清单

第一章内容。`;
    const secondChapter = `# 第二章

## 检查清单

第二章内容。`;
    const text = `${firstChapter}\n\n${secondChapter}\n`;
    const before = createDocumentIndex({ text });
    const beforeIds = before.headings.map((heading) => heading.id).sort();
    const reordered = `${secondChapter}\n\n${firstChapter}\n`;
    const after = createDocumentIndex({ text: reordered });

    expect(after.headings.map((heading) => heading.id).sort()).toEqual(beforeIds);
  });

  it('handles skipped levels, empty sections and old anchors', () => {
    const text = `# 根章节

### 跳级标题

正文。

<a id="legacy-target"></a>
## 旧章节

[旧锚点链接](#legacy-target)

# 空章节

# 尾章
`;
    const index = createDocumentIndex({ text });

    expect(index.toc.map((item) => item.number)).toEqual(['1', '1.1', '1.2', '2', '3']);
    expect(index.toc[1].depth).toBe(2);
    expect(index.headings[2].id).toBe('legacy-target');
    expect(index.headings[3].empty).toBe(true);
    expect(index.references[0].valid).toBe(true);
    expect(index.references[0].resolvedId).toBe('legacy-target');
  });

  it('does not mark a parent as empty when a descendant has content', () => {
    const text = `# 有内容的父章

## 子章节

这里是实际正文。

# 真正空章

# 尾章
`;
    const index = createDocumentIndex({ text });

    expect(index.headings[0].empty).toBe(false);
    expect(index.headings[1].empty).toBe(false);
    expect(index.headings[2].empty).toBe(true);
  });

  it('reserves explicit ids before assigning automatic ids', () => {
    const text = `# 引言

## 其他 {#intro}

### 引言
`;
    const index = createDocumentIndex({ text });

    expect(index.byId.intro.title).toBe('其他');
    expect(index.headings[2].id).not.toBe('intro');
    expect(new Set(index.headings.map((heading) => heading.id)).size).toBe(3);
  });

  it('reuses unaffected sections in a 200k character document', () => {
    const text = createStressDocument(200_000);
    expect(text.length).toBeGreaterThanOrEqual(200_000);

    const before = createDocumentIndex({ text });
    expect(before.metrics.totalSections).toBeGreaterThan(100);

    const changedText = text.replace(
      '本章用于验收长文档增量更新。章节序号 1，初次载入时只建立一次索引。',
      '本章用于验收长文档增量更新。这里只修改了第一章的导语。'
    );
    expect(changedText).not.toBe(text);

    const after = createDocumentIndex({ text: changedText, previous: before });
    expect(after.metrics.parsedSections).toBe(1);
    expect(after.metrics.reusedSections).toBe(before.metrics.totalSections - 1);
    expect(after.metrics.changedSections).toBe(1);
    expect(after.headings.map((heading) => heading.id)).toEqual(
      before.headings.map((heading) => heading.id)
    );

    const repeated = createDocumentIndex({ text: changedText, previous: after });
    expect(repeated.metrics.parsedSections).toBe(0);
    expect(repeated.headings.map((heading) => heading.id)).toEqual(
      after.headings.map((heading) => heading.id)
    );
  });
});
