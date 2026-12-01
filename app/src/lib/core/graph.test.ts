import { describe, expect, it } from 'vitest';
import {
  ancestorClosure,
  isAncestor,
  mergeBase,
  reachableFromAny
} from './graph';
import type { TimelineEvent } from './types';

function event(
  id: string,
  seq: number,
  parentIds: string[],
  branchId = 'b'
): TimelineEvent {
  return {
    id,
    seq,
    type: 'edit',
    branchId,
    parentIds,
    timestamp: seq,
    title: id,
    snapshot: ''
  };
}

describe('graph DAG 工具', () => {
  const events = {
    r: event('r', 1, []),
    a: event('a', 2, ['r']),
    b: event('b', 3, ['a']),
    c: event('c', 4, ['a']),
    m: event('m', 5, ['b', 'c'])
  };

  it('祖先闭包沿全部父节点向上遍历，包含合并的双向来源', () => {
    expect([...ancestorClosure(events, 'm')].sort()).toEqual(['a', 'b', 'c', 'm', 'r']);
  });

  it('多起点并集只包含可达节点', () => {
    const reachable = reachableFromAny(events, ['b']);
    expect(reachable.has('c')).toBe(false);
    expect(reachable.has('r')).toBe(true);
    const both = reachableFromAny(events, ['b', 'c']);
    expect(both.has('b')).toBe(true);
    expect(both.has('c')).toBe(true);
  });

  it('正确判定祖先关系（不含自身）', () => {
    expect(isAncestor(events, 'r', 'm')).toBe(true);
    expect(isAncestor(events, 'm', 'r')).toBe(false);
    expect(isAncestor(events, 'm', 'm')).toBe(false);
  });

  it('合并基准取最近共同祖先', () => {
    expect(mergeBase(events, 'b', 'c')).toBe('a');
    expect(mergeBase(events, 'm', 'a')).toBe('a');
  });
});
