import { describe, expect, it } from 'vitest';
import { AliasGraph } from '../src/engine/aliasGraph';
import { sampleInput } from '../src/data/sample';

describe('AliasGraph', () => {
  const graph = new AliasGraph(sampleInput.targets, sampleInput.vocab);

  it('直接别名可达', () => {
    const p = graph.path('姓名', 'customer_name');
    expect(p).not.toBeNull();
    expect(p!.via).toEqual([]);
  });

  it('缩略词展开:qty -> quantity', () => {
    const p = graph.path('qty', 'quantity');
    expect(p).not.toBeNull();
    expect(p!.via).toEqual([]);
  });

  it('别名传递:跨多步可达且路径可解释', () => {
    const p = graph.path('数量', 'qty');
    expect(p).not.toBeNull();
    expect(p!.via.length).toBeGreaterThanOrEqual(1);
    expect(p!.via).toContain('quantity');
  });

  it('检测别名循环:昵称 -> 网名 -> nickname -> 昵称', () => {
    expect(graph.cycles.length).toBeGreaterThanOrEqual(1);
    const all = graph.cycles.flatMap((c) => c.nodes);
    expect(all).toContain('昵称');
    expect(all).toContain('网名');
    expect(all).toContain('nickname');
  });

  it('不可达节点返回 null', () => {
    expect(graph.path('邮箱', 'quantity')).toBeNull();
  });
});
