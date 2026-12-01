import { describe, expect, it } from 'vitest';
import { diffLines, threeWayMerge } from './diff';

describe('diffLines', () => {
  it('输出增删改的行级操作', () => {
    const ops = diffLines(['a', 'b', 'c'], ['a', 'x', 'c']);
    const types = ops.map((op) => op.type).join(',');
    expect(types).toContain('remove');
    expect(types).toContain('add');
    const removed = ops.find((op) => op.type === 'remove');
    const added = ops.find((op) => op.type === 'add');
    expect(removed?.lines).toEqual(['b']);
    expect(added?.lines).toEqual(['x']);
  });
});

describe('threeWayMerge', () => {
  it('双方修改不同区域时自动合并且无冲突', () => {
    const base = ['1', '2', '3'].join('\n');
    const ours = ['1', 'two', '3'].join('\n');
    const theirs = ['1', '2', '3', '4'].join('\n');
    const result = threeWayMerge(base, ours, theirs);
    expect(result.conflict).toBe(false);
    expect(result.text.split('\n')).toEqual(['1', 'two', '3', '4']);
  });

  it('双方相同修改只保留一份', () => {
    const base = ['1', '2'].join('\n');
    const result = threeWayMerge(base, ['1', 'x'].join('\n'), ['1', 'x'].join('\n'));
    expect(result.conflict).toBe(false);
    expect(result.text).toBe(['1', 'x'].join('\n'));
  });

  it('双方修改同一区域且内容不同时报冲突并保留两侧文本', () => {
    const base = ['1', '2', '3'].join('\n');
    const ours = ['1', 'A', '3'].join('\n');
    const theirs = ['1', 'B', '3'].join('\n');
    const result = threeWayMerge(base, ours, theirs);
    expect(result.conflict).toBe(true);
    expect(result.text).toContain('<<<<<<< 当前分支');
    expect(result.text).toContain('A');
    expect(result.text).toContain('B');
    expect(result.text).toContain('>>>>>>> 来源分支');
  });

  it('一侧删除、另一侧保留时采用删除结果', () => {
    const base = ['1', '2', '3'].join('\n');
    const ours = ['1', '3'].join('\n');
    const result = threeWayMerge(base, ours, base);
    expect(result.conflict).toBe(false);
    expect(result.text.split('\n')).toEqual(['1', '3']);
  });
});
