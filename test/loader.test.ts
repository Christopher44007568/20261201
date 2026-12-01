import { describe, expect, it } from 'vitest';
import { loadInputs, safeParseJson } from '../src/core/loader';
import type { Issue } from '../src/core/types';

describe('loadInputs 容错加载', () => {
  it('接受裸数组与包装对象两种形态', () => {
    const wrapped = loadInputs({
      chaptersRaw: { data: [{ id: 'c1', title: '章节一' }] },
      paragraphsRaw: [{ id: 'p1', text: '段落一' }],
      filesRaw: { manifest: [{ id: 'f1', path: 'a.jsonl' }] },
    });
    expect(wrapped.inputs.chapters[0].id).toBe('c1');
    expect(wrapped.inputs.paragraphs[0].id).toBe('p1');
    expect(wrapped.inputs.files[0].id).toBe('f1');
  });

  it('缺 id、非对象与不可解析结构都产生 Issue 而不抛异常', () => {
    const { inputs, issues } = loadInputs({
      chaptersRaw: [{ title: '无 id' }, '字符串项', { id: 'c1' }],
      paragraphsRaw: 'not-an-array',
      filesRaw: [],
    });
    expect(inputs.chapters.map((item) => item.id)).toEqual(['c1']);
    expect(inputs.paragraphs).toEqual([]);
    expect(issues.filter((issue) => issue.code === 'PARSE_ERROR').length).toBeGreaterThanOrEqual(2);
  });

  it('safeParseJson 捕获语法错误并记录问题', () => {
    const issues: Issue[] = [];
    expect(safeParseJson('{bad', 'chapters.json', issues)).toBeUndefined();
    expect(issues[0].code).toBe('PARSE_ERROR');
  });
});
