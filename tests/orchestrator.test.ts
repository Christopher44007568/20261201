import { describe, expect, it } from 'vitest';
import { Orchestrator } from '../src/engine/orchestrator';
import { sampleInput } from '../src/data/sample';
import type { EngineInput } from '../src/engine/types';

function freshInput(): EngineInput {
  return structuredClone(sampleInput);
}

describe('Orchestrator 候选映射(可解释)', () => {
  const orch = new Orchestrator(freshInput());

  it('中文表头经别名命中英文字段', () => {
    const m = orch.mappings.get('t_name')!;
    expect(m.status).toBe('auto');
    expect(m.sources).toEqual(['h1']);
    expect(m.candidates[0].reasons.join()).toContain('别名');
  });

  it('全角表头归一化后完全匹配', () => {
    const m = orch.mappings.get('t_age')!;
    expect(m.sources).toEqual(['h2']);
    expect(m.candidates[0].score).toBe(1);
    expect(m.preview).toBe('34'); // 全角数字 ３４ -> 34
  });

  it('缩略词 QTY 经词表展开命中 quantity,并触发单位换算', () => {
    const m = orch.mappings.get('t_qty')!;
    const h3 = m.candidates.find((c) => c.headerId === 'h3')!;
    expect(h3.reasons.join()).toMatch(/别名|缩略词/);
    expect(m.transforms.some((t) => t.kind === 'unit')).toBe(true);
    expect(m.preview).toBe('0.5'); // 500 克 -> 0.5 kg
  });

  it('一个目标多个高分来源时标记为歧义', () => {
    expect(orch.mappings.get('t_qty')!.status).toBe('ambiguous'); // QTY(克) 与 数量(个)
    expect(orch.mappings.get('t_phone')!.status).toBe('ambiguous'); // Phone No. 与 备用电话
    const kinds = orch.conflicts.map((c) => c.kind);
    expect(kinds).toContain('ambiguous-target');
  });

  it('复合字段自动汇聚多个来源并拼接', () => {
    const m = orch.mappings.get('t_addr')!;
    expect(m.status).toBe('auto');
    expect(m.sources).toEqual(['h6', 'h7', 'h8']);
    expect(m.preview).toBe('浙江省 杭州市 文三路 100 号');
  });

  it('别名循环被检测并标记为已解释的等价环', () => {
    const cycles = orch.conflicts.filter((c) => c.kind === 'alias-cycle');
    expect(cycles.length).toBeGreaterThanOrEqual(1);
    const nickCycle = cycles.find((c) => c.message.includes('昵称'))!;
    expect(nickCycle).toBeTruthy();
    expect(nickCycle.message).toContain('网名');
    expect(nickCycle.resolved).toBe(true);
    expect(orch.mappings.get('t_nick')!.sources).toEqual(['h11']);
  });

  it('无候选的字段保持未映射,覆盖率可计算', () => {
    expect(orch.mappings.get('t_email')!.status).toBe('unmapped');
    const cov = orch.coverage();
    expect(cov).toEqual({ mapped: 7, total: 8, percent: 7 / 8 });
  });
});

describe('Orchestrator 增量重算', () => {
  it('修改一个上游字段只重算受影响映射', () => {
    const orch = new Orchestrator(freshInput());
    const before = new Map(orch.mappings);
    orch.recomputeLog.length = 0;
    const affected = orch.updateHeader('h8', ['地址', '详细街道'], '文三路 200 号');
    expect(affected).toEqual(['t_addr']);
    expect(orch.recomputeLog).toEqual(['t_addr']);
    for (const [id, mapping] of orch.mappings) {
      if (id !== 't_addr') expect(mapping).toBe(before.get(id)); // 引用不变,未重算
    }
    expect(orch.mappings.get('t_addr')!.preview).toBe('浙江省 杭州市 文三路 200 号');
  });

  it('改表头名称只影响候选分数变化的目标', () => {
    const orch = new Orchestrator(freshInput());
    orch.recomputeLog.length = 0;
    const affected = orch.updateHeader('h5', ['订单', '邮箱'], 'a@b.com');
    expect(affected).toEqual(['t_date', 't_email']);
    expect(orch.mappings.get('t_date')!.status).toBe('unmapped');
    expect(orch.mappings.get('t_email')!.status).toBe('auto');
  });

  it('增量重算结果与全量重算一致', () => {
    const input = freshInput();
    const inc = new Orchestrator(input);
    inc.updateHeader('h2', ['基本信息', '年龄'], '４５');
    const full = new Orchestrator(input);
    expect(inc.snapshot()).toEqual(full.snapshot());
  });
});

describe('Orchestrator 保存与恢复', () => {
  it('恢复后覆盖率、冲突清单、转换结果完全一致', () => {
    const orch = new Orchestrator(freshInput());
    orch.decide('t_phone', ['h9']); // 人工消除歧义
    orch.decide('t_qty', ['h4'], [{ kind: 'toNumber' }]); // 选择 数量(个) 并自定义转换链
    orch.setTransforms('t_name', [{ kind: 'trim' }]);
    const snapshot = orch.snapshot();
    const saved = JSON.parse(JSON.stringify(orch.serialize()));
    const restored = Orchestrator.restore(freshInput(), saved);
    expect(restored.snapshot()).toEqual(snapshot);
    expect(restored.coverage()).toEqual(orch.coverage());
    expect(restored.mappings.get('t_name')!.preview).toBe('张三');
    expect(restored.mappings.get('t_qty')!.preview).toBe('1200');
  });
});
