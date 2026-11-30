import { describe, expect, it } from 'vitest';
import { alignVersions } from './align';
import { charDiff, similarity, splitParagraphs } from './text';

describe('splitParagraphs', () => {
  it('按空行和单换行切分并过滤空白', () => {
    const paragraphs = splitParagraphs('第一段\n\n第二段\r\n\r\n\n  第三段 \n');
    expect(paragraphs.map((item) => item.text)).toEqual(['第一段', '第二段', '第三段']);
    expect(paragraphs.map((item) => item.index)).toEqual([0, 1, 2]);
  });
});

describe('similarity', () => {
  it('相同文本为 1，完全不同接近 0', () => {
    expect(similarity('序言写作', '序言写作')).toBe(1);
    expect(similarity('abc', 'xyz')).toBe(0);
    expect(similarity('这本书记录了夏天', '这本书记录了漫长的夏天')).toBeGreaterThan(0.5);
  });
});

describe('charDiff', () => {
  it('输出相等、插入、删除分段', () => {
    const segments = charDiff(' abc', 'axbc');
    const joined = segments.map((segment) => segment.text).join('');
    expect(joined).toBe(' axbc');
    expect(segments.some((segment) => segment.type === 'insert')).toBe(true);
  });
});

describe('alignVersions', () => {
  it('纯调序被识别为 moved 而非全部重写', () => {
    const left = splitParagraphs('甲段\n\n乙段\n\n丙段');
    const right = splitParagraphs('丙段\n\n甲段\n\n乙段');
    const rows = alignVersions(left, right);

    expect(rows).toHaveLength(3);
    expect(rows.every((row) => row.matched)).toBe(true);
    expect(rows.filter((row) => row.kind === 'moved').length).toBeGreaterThan(0);
    expect(rows.some((row) => row.kind === 'modified' || row.kind === 'added')).toBe(false);
  });

  it('调序同时改写时标记 moved-modified', () => {
    const left = splitParagraphs('甲段原文内容保持稳定\n\n乙段原文内容保持稳定');
    const right = splitParagraphs('乙段原文内容保持稳定\n\n甲段原文内容保持稳定并补充了一些新的说明');
    const rows = alignVersions(left, right);
    const movedModified = rows.filter((row) => row.kind === 'moved-modified');
    expect(movedModified.length).toBe(1);
  });

  it('识别新增与删除且不丢段落', () => {
    const left = splitParagraphs('保留段\n\n删除段');
    const right = splitParagraphs('新增段\n\n保留段');
    const rows = alignVersions(left, right);
    expect(rows.map((row) => row.kind).sort()).toEqual(['added', 'deleted', 'same']);
  });

  it('小幅修改标记为 modified 而不是删除加新增', () => {
    const left = splitParagraphs('这是一段需要微调的序言文字');
    const right = splitParagraphs('这是一段经过微调的序言文字哦');
    const rows = alignVersions(left, right);
    expect(rows).toHaveLength(1);
    expect(rows[0].kind).toBe('modified');
  });
});
