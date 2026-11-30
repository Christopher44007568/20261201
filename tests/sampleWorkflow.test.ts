import { describe, expect, it } from 'vitest';
import { AdvisorEngine } from '../src/lib/engine/engine';
import { AdoptionManager, evidenceFingerprint } from '../src/lib/engine/adoptions';
import { parseCsv, toCsv } from '../src/lib/data/csv';
import { sampleRecords, sampleRules } from '../src/lib/data/sampleData';

describe('示例数据端到端验收', () => {
  it('A 组越界记录同时出现截断与插值冲突，边界值与真实零无 limit 证据', () => {
    const engine = new AdvisorEngine(sampleRecords, sampleRules);
    const a4 = engine.getAssessment('a4')!;
    expect(a4.hasConflict).toBe(true);
    const actions = a4.candidates.map((candidate) => candidate.action);
    expect(actions).toContain('clip');
    expect(actions).toContain('interpolate');

    const a3 = engine.getAssessment('a3')!;
    const a7 = engine.getAssessment('a7')!;
    expect(a3.evidences.some((e) => e.rule === 'limit')).toBe(false);
    expect(a7.evidences.some((e) => e.rule === 'limit')).toBe(false);
  });

  it('B 组整列为零：零保持、空值走 missing，统计量 allZero 为真', () => {
    const engine = new AdvisorEngine(sampleRecords, sampleRules);
    expect(engine.getStats('B组').allZero).toBe(true);
    const b1 = engine.getAssessment('b1')!;
    expect(b1.defaultAction).toBe('keep');
    const b4 = engine.getAssessment('b4')!;
    expect(b4.evidences.some((e) => e.rule === 'missing')).toBe(true);
  });

  it('C 组空值、状态记录与分组离群分别得到对应动作', () => {
    const engine = new AdvisorEngine(sampleRecords, sampleRules);
    const c2 = engine.getAssessment('c2')!;
    expect(c2.evidences.some((e) => e.rule === 'missing')).toBe(true);
    expect(c2.candidates.some((c) => c.action === 'interpolate')).toBe(true);

    const c7 = engine.getAssessment('c7')!;
    expect(c7.evidences.every((e) => e.rule === 'status')).toBe(true);
    const c9 = engine.getAssessment('c9')!;
    expect(c9.candidates[0].action).toBe('exclude');
  });

  it('批量采纳所有默认候选后审计通过，数量与证据链指纹一致', () => {
    const engine = new AdvisorEngine(structuredClone(sampleRecords), sampleRules);
    const manager = new AdoptionManager(engine.getRecords());
    const requests = engine
      .getAllAssessments()
      .filter((assessment) => assessment.candidates.length > 0)
      .map((assessment) => ({
        recordId: assessment.recordId,
        candidate: assessment.candidates[0]
      }));

    const { adoptions, applied } = manager.adoptBatch(
      requests,
      new Map(engine.getAllAssessments().map((a) => [a.recordId, a]))
    );
    expect(adoptions.length).toBe(requests.length);
    expect(applied.length).toBe(requests.length);

    engine.invalidateRecords(applied.map((item) => item.record.id));
    const report = manager.audit(
      new Map(engine.getAllAssessments().map((a) => [a.recordId, a])),
      requests.length
    );
    expect(report.ok).toBe(true);
    for (const adoption of adoptions) {
      expect(evidenceFingerprint(adoption.evidenceSnapshot)).toHaveLength(8);
    }
  });

  it('CSV 往返保持空值与真实零的区分', () => {
    const csv = toCsv(sampleRecords);
    const parsed = parseCsv(csv);
    const b4 = parsed.find((record) => record.id === 'b4')!;
    const b1 = parsed.find((record) => record.id === 'b1')!;
    expect(b4.value).toBeNull();
    expect(b1.value).toBe(0);
  });
});
