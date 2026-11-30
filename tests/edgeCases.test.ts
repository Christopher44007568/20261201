import { describe, expect, it } from 'vitest';
import { AdvisorEngine } from '../src/lib/engine/engine';
import type { DataRecord, GroupRule } from '../src/lib/engine/types';

const allRules = ['limit', 'quantile', 'neighbor', 'group', 'status', 'missing', 'zerocolumn'] as const;

function rule(overrides: Partial<GroupRule> = {}): GroupRule {
  return {
    lowerLimit: 0,
    upperLimit: 100,
    lowerQuantile: 0.05,
    upperQuantile: 0.95,
    zScoreThreshold: 2,
    neighborSigma: 2,
    enabledRules: [...allRules],
    ...overrides
  };
}

function records(values: (number | null)[], group = 'G'): DataRecord[] {
  return values.map((value, index) => ({
    id: `${group.toLowerCase()}-r${index + 1}`,
    group,
    seq: index + 1,
    value,
    status: 'active' as const
  }));
}

describe('边界值处理', () => {
  it('恰好等于上下限的边界值合法，不产生 limit 证据', () => {
    const data = records([10, 0, 100, 50, 60]);
    const engine = new AdvisorEngine(data, { G: rule() });
    const atLower = engine.getAssessment('g-r2')!;
    const atUpper = engine.getAssessment('g-r3')!;
    expect(atLower.evidences.some((e) => e.rule === 'limit')).toBe(false);
    expect(atUpper.evidences.some((e) => e.rule === 'limit')).toBe(false);
  });

  it('严格越界才触发 limit 证据，并给出截断候选', () => {
    const data = records([10, -0.001, 100.001, 50, 60]);
    const engine = new AdvisorEngine(data, { G: rule() });
    const low = engine.getAssessment('g-r2')!;
    const high = engine.getAssessment('g-r3')!;
    expect(low.evidences.find((e) => e.rule === 'limit')).toBeTruthy();
    expect(high.evidences.find((e) => e.rule === 'limit')).toBeTruthy();
    expect(low.candidates.find((c) => c.action === 'clip')?.suggestedValue).toBe(0);
    expect(high.candidates.find((c) => c.action === 'clip')?.suggestedValue).toBe(100);
  });
});

describe('真实零、空值与整列为零', () => {
  it('真实零不触发 missing 证据，且在正常组中参与统计', () => {
    const data = records([0, 10, 20, 30]);
    const engine = new AdvisorEngine(data, { G: rule() });
    const zeroRecord = engine.getAssessment('g-r1')!;
    expect(zeroRecord.evidences.some((e) => e.rule === 'missing')).toBe(false);
    expect(engine.getStats('G').count).toBe(4);
  });

  it('空值触发 missing 证据并区分于真实零，优先插值', () => {
    const data = records([10, null, 30]);
    const engine = new AdvisorEngine(data, { G: rule() });
    const empty = engine.getAssessment('g-r2')!;
    const missing = empty.evidences.find((e) => e.rule === 'missing')!;
    expect(missing).toBeTruthy();
    expect(missing.facts.median).not.toBeNull();
    const interpolate = missing.candidates.find((c) => c.action === 'interpolate')!;
    expect(interpolate.suggestedValue).toBeCloseTo(20);
  });

  it('整列为零时真实零保持，分位数/相邻/z 分数规则让位', () => {
    const data = records([0, 0, 0, 0]);
    const engine = new AdvisorEngine(data, { G: rule() });
    expect(engine.getStats('G').allZero).toBe(true);
    for (const id of ['g-r1', 'g-r2', 'g-r3', 'g-r4']) {
      const assessment = engine.getAssessment(id)!;
      expect(assessment.evidences.some((e) => e.rule === 'quantile')).toBe(false);
      expect(assessment.evidences.some((e) => e.rule === 'neighbor')).toBe(false);
      expect(assessment.evidences.some((e) => e.rule === 'group')).toBe(false);
      const zeroEvidence = assessment.evidences.find((e) => e.rule === 'zerocolumn')!;
      expect(zeroEvidence).toBeTruthy();
      expect(zeroEvidence.candidates[0].action).toBe('keep');
    }
  });

  it('整列为零但含空值时，空值仍按 missing 规则处理', () => {
    const data = records([0, null, 0]);
    const engine = new AdvisorEngine(data, { G: rule() });
    const empty = engine.getAssessment('g-r2')!;
    expect(empty.evidences.some((e) => e.rule === 'missing')).toBe(true);
  });
});

describe('记录状态', () => {
  it('draft/archived 只产生状态证据并建议保持', () => {
    const data: DataRecord[] = [
      { id: 'd1', group: 'G', seq: 1, value: 999, status: 'draft' },
      { id: 'd2', group: 'G', seq: 2, value: 999, status: 'archived' }
    ];
    const engine = new AdvisorEngine(data, { G: rule() });
    for (const id of ['d1', 'd2']) {
      const assessment = engine.getAssessment(id)!;
      expect(assessment.evidences.every((e) => e.rule === 'status')).toBe(true);
      expect(assessment.defaultAction).toBe('keep');
    }
  });

  it('excluded 记录给出排除候选且不参与组统计', () => {
    const data: DataRecord[] = [
      { id: 'x1', group: 'G', seq: 1, value: 10, status: 'active' },
      { id: 'x2', group: 'G', seq: 2, value: 999, status: 'excluded' }
    ];
    const engine = new AdvisorEngine(data, { G: rule() });
    expect(engine.getStats('G').count).toBe(1);
    const assessment = engine.getAssessment('x2')!;
    expect(assessment.candidates[0].action).toBe('exclude');
  });
});

describe('增量重算', () => {
  it('修改一组阈值只重算该组记录，无关组版本不变', () => {
    const data = [...records([10, 20, 30], 'A'), ...records([40, 50, 60], 'B')];
    const engine = new AdvisorEngine(data, { A: rule(), B: rule() });
    const bVersionBefore = engine.getAssessment(
      data.find((d) => d.group === 'B')!.id
    )!.version;
    const affected = engine.updateGroupRule('A', rule({ upperLimit: 15 }));
    expect(affected.every((id) => data.find((d) => d.id === id)!.group === 'A')).toBe(true);
    const bVersionAfter = engine.getAssessment(
      data.find((d) => d.group === 'B')!.id
    )!.version;
    expect(bVersionAfter).toBe(bVersionBefore);
  });

  it('收紧上限后仅目标组出现新的越界证据', () => {
    const data = [...records([10, 20, 30], 'A'), ...records([40, 50, 60], 'B')];
    const engine = new AdvisorEngine(data, { A: rule(), B: rule() });
    engine.updateGroupRule('A', rule({ upperLimit: 25 }));
    const r3 = data.find((d) => d.group === 'A' && d.seq === 3)!;
    expect(engine.getAssessment(r3.id)!.evidences.some((e) => e.rule === 'limit')).toBe(true);
    const bRecord = data.find((d) => d.group === 'B' && d.seq === 1)!;
    expect(engine.getAssessment(bRecord.id)!.evidences.some((e) => e.rule === 'limit')).toBe(false);
  });
});

describe('规则冲突并列', () => {
  it('越界记录同时给出截断与插值候选时标记冲突并并列展示', () => {
    const data = records([10, 12, -5, 11, 13]);
    const engine = new AdvisorEngine(data, { G: rule() });
    const assessment = engine.getAssessment('g-r3')!;
    expect(assessment.hasConflict).toBe(true);
    const actions = assessment.candidates.map((c) => c.action);
    expect(actions).toContain('clip');
    expect(actions).toContain('interpolate');
    const rules = new Set(
      assessment.evidences.flatMap((e) => e.candidates.map((c) => c.sourceRule))
    );
    expect(rules.has('limit')).toBe(true);
  });
});
