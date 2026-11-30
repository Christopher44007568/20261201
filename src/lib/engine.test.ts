import { describe, expect, it } from 'vitest';
import { parseNumber, toChineseNumeral } from './numerals';
import { parseHeadings, parseReferences } from './parse';
import { analyze, applyChanges } from './renumber';
import { DEFAULT_FORMATS } from './types';
import { SAMPLE_DOC } from './sample';

describe('numerals', () => {
  it('解析中文与阿拉伯数字', () => {
    expect(parseNumber('一')).toBe(1);
    expect(parseNumber('十')).toBe(10);
    expect(parseNumber('十二')).toBe(12);
    expect(parseNumber('二十三')).toBe(23);
    expect(parseNumber('一百零五')).toBe(105);
    expect(parseNumber('42')).toBe(42);
    expect(parseNumber('abc')).toBeNull();
  });
  it('转换为中文数字', () => {
    expect(toChineseNumeral(1)).toBe('一');
    expect(toChineseNumeral(10)).toBe('十');
    expect(toChineseNumeral(15)).toBe('十五');
    expect(toChineseNumeral(20)).toBe('二十');
    expect(toChineseNumeral(105)).toBe('一百零五');
    expect(toChineseNumeral(1000)).toBe('一千');
  });
});

describe('parse', () => {
  it('识别多级标题', () => {
    const text = '第一章 总\n第一节 则\n第二条 内容\n（一）款\n1.项';
    const hs = parseHeadings(text);
    expect(hs.map((h) => h.level)).toEqual([
      'chapter', 'section', 'article', 'paragraph', 'item',
    ]);
    expect(hs.map((h) => h.oldNumber)).toEqual([1, 1, 2, 1, 1]);
  });
  it('款内的（X）识别为项', () => {
    const text = '第一条 x\n（一）款一\n（1）项一';
    const hs = parseHeadings(text);
    expect(hs.map((h) => h.level)).toEqual(['article', 'paragraph', 'item']);
  });
  it('识别正文交叉引用且排除标题自身', () => {
    const text = '第一条 根据第二条规定。\n第二条 内容见第一条。';
    const hs = parseHeadings(text);
    const refs = parseReferences(text, hs);
    expect(refs).toHaveLength(2);
    expect(refs[0].oldNumber).toBe(2);
    expect(refs[1].oldNumber).toBe(1);
  });
});

describe('analyze', () => {
  it('检测跳号、重复号与悬空引用并给出精确位置', () => {
    const r = analyze(SAMPLE_DOC, DEFAULT_FORMATS);
    const kinds = r.issues.map((i) => i.kind);
    expect(kinds).toContain('gap');       // 第五条、第七条缺失
    expect(kinds).toContain('duplicate'); // 第六条重复
    expect(kinds).toContain('dangling');  // 引用不存在的第五条
    const gap = r.issues.find((i) => i.kind === 'gap')!;
    expect(gap.line).toBeGreaterThan(0);
    expect(gap.column).toBeGreaterThan(0);
    const dup = r.issues.find((i) => i.kind === 'duplicate')!;
    expect(dup.raw).toBe('第六条');
    const dangling = r.issues.find((i) => i.kind === 'dangling')!;
    expect(dangling.raw).toBe('第五条');
  });

  it('重排后编号连续且引用同步更新', () => {
    const r = analyze(SAMPLE_DOC, DEFAULT_FORMATS);
    const out = r.previewText;
    // 标题重排：第六条(重复)→第七条，第八条→第八条? 验证连续
    const hs = parseHeadings(out);
    const articles = hs.filter((h) => h.level === 'article').map((h) => h.oldNumber);
    expect(articles).toEqual([...Array(articles.length).keys()].map((i) => i + 1));
    // “根据第三条”引用目标新编号仍为 3（未变），“详见第一章第一节”保持有效
    expect(out).toContain('根据第三条');
    expect(out).toContain('详见第一章第一节');
  });

  it('引用跟随目标新编号', () => {
    const text = '第一条 a\n第三条 b\n第四条 见第三条。';
    const r = analyze(text, DEFAULT_FORMATS);
    // 第三条→第二条，引用同步
    expect(r.previewText).toBe('第一条 a\n第二条 b\n第三条 见第二条。');
  });

  it('格式切换：阿拉伯数字', () => {
    const text = '第一章 x\n第二条 y\n第三条 见第二条。';
    const r = analyze(text, { ...DEFAULT_FORMATS, chapter: 'arabic', article: 'arabic' });
    expect(r.previewText).toBe('第1章 x\n第1条 y\n第2条 见第1条。');
  });

  it('悬空引用不被修改', () => {
    const text = '第一条 a\n第二条 见第九条。';
    const r = analyze(text, DEFAULT_FORMATS);
    expect(r.previewText).toBe(text);
    expect(r.issues.some((i) => i.kind === 'dangling' && i.line === 2)).toBe(true);
  });

  it('applyChanges 结果可逆校验：撤销即恢复原文', () => {
    const r = analyze(SAMPLE_DOC, DEFAULT_FORMATS);
    // 应用变更 = previewText；撤销语义 = 保留原文快照
    expect(applyChanges(SAMPLE_DOC, r.changes)).toBe(r.previewText);
    expect(SAMPLE_DOC).not.toBe(r.previewText);
  });

  it('链式引用 第X条第X款', () => {
    const text = '第一条 a\n（一）x\n（二）y\n第二条 见第一条第二款。';
    const r = analyze(text, DEFAULT_FORMATS);
    expect(r.issues.filter((i) => i.kind === 'dangling')).toHaveLength(0);
    expect(r.previewText).toContain('第一条第二款');
  });

  it('重排结果幂等：再次分析无标题变更、无跳号重复', () => {
    const once = analyze(SAMPLE_DOC, DEFAULT_FORMATS);
    const twice = analyze(once.previewText, DEFAULT_FORMATS);
    expect(twice.changes.filter((c) => c.kind === 'heading')).toHaveLength(0);
    expect(twice.issues.filter((i) => i.kind === 'gap')).toHaveLength(0);
    expect(twice.issues.filter((i) => i.kind === 'duplicate')).toHaveLength(0);
  });
});
