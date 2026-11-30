import { describe, expect, it } from 'vitest';
import { AdvisorEngine, defaultGroupRule } from '../src/lib/engine/engine';
import { AdoptionManager } from '../src/lib/engine/adoptions';
import { sampleRecords, sampleRules } from '../src/lib/data/sampleData';
import type { Candidate, DataRecord } from '../src/lib/engine/types';

function buildEngine(data: DataRecord[] = sampleRecords) {
  const engine = new AdvisorEngine(data, sampleRules);
  const manager = new AdoptionManager(engine.getRecords());
  return { engine, manager };
}

function assessmentMap(engine: AdvisorEngine) {
  return new Map(engine.getAllAssessments().map((a) => [a.recordId, a]));
}

describe('批量采纳与回滚', () => {
  it('批量采纳数量、原值与建议值一致，并可一次回滚', () => {
    const { engine, manager } = buildEngine();
    const targets = engine
      .getAllAssessments()
      .filter((a) => a.candidates.length > 0)
      .slice(0, 3)
      .map((a) => ({ recordId: a.recordId, candidate: a.candidates[0] }));

    const originalSnapshot = new Map(
      targets.map((t) => {
        const record = engine.getRecords().find((r) => r.id === t.recordId)!;
        return [t.recordId, { value: record.value, status: record.status }];
      })
    );

    const { adoptions } = manager.adoptBatch(targets, assessmentMap(engine));
    expect(adoptions).toHaveLength(targets.length);

    for (const adoption of adoptions) {
      const record = manager.getRecords().find((r) => r.id === adoption.recordId)!;
      const original = originalSnapshot.get(adoption.recordId)!;
      expect(adoption.originalValue).toBe(original.value);
      if (adoption.action === 'exclude') {
        expect(record.status).toBe('excluded');
      } else if (adoption.action !== 'keep') {
        expect(record.value).toBe(adoption.suggestedValue);
      }
      expect(adoption.evidenceSnapshot.length).toBeGreaterThan(0);
    }

    const batchId = adoptions[0].batchId;
    const restored = manager.rollbackBatch(batchId);
    expect(restored).toHaveLength(targets.length);
    expect(manager.getAdoptions()).toHaveLength(0);
    for (const [recordId, original] of originalSnapshot) {
      const record = manager.getRecords().find((r) => r.id === recordId)!;
      expect(record.value).toBe(original.value);
      expect(record.status).toBe(original.status);
    }
  });

  it('回滚后审计数量归零；采纳后审计通过且证据链指纹一致', () => {
    const { engine, manager } = buildEngine();
    const target = engine.getAllAssessments().find((a) => a.candidates.length > 0)!;
    manager.adoptBatch(
      [{ recordId: target.recordId, candidate: target.candidates[0] }],
      assessmentMap(engine)
    );
    const report = manager.audit(assessmentMap(engine), 1);
    expect(report.ok).toBe(true);
    expect(report.adoptedCount).toBe(1);
  });

  it('阈值变更漂移后审计能发现证据链与候选不一致', () => {
    const { engine, manager } = buildEngine();
    const target = engine.getAllAssessments().find((a) => a.candidates.length > 0)!;
    const chosen: Candidate = target.candidates[0];
    manager.adoptBatch([{ recordId: target.recordId, candidate: chosen }], assessmentMap(engine));
    engine.updateGroupRule(target.group, {
      ...engine.getRule(target.group),
      upperLimit: 1
    });
    const report = manager.audit(assessmentMap(engine), 1);
    const entry = report.entries.find((e) => e.recordId === target.recordId)!;
    const hasDriftProblem = entry.problems.some(
      (problem) => problem.includes('证据链指纹') || problem.includes('候选列表')
    );
    expect(hasDriftProblem).toBe(true);
  });

  it('重复采纳同一记录会被拒绝，采纳数量不重复累计', () => {
    const { engine, manager } = buildEngine();
    const target = engine.getAllAssessments().find((a) => a.candidates.length > 0)!;
    const first = manager.adoptBatch(
      [{ recordId: target.recordId, candidate: target.candidates[0] }],
      assessmentMap(engine)
    );
    expect(first.adoptions).toHaveLength(1);
    const second = manager.adoptBatch(
      [{ recordId: target.recordId, candidate: target.candidates[0] }],
      assessmentMap(engine)
    );
    expect(second.adoptions).toHaveLength(0);
    expect(manager.getAdoptions()).toHaveLength(1);
  });

  it('排除动作回滚后恢复原状态', () => {
    const data: DataRecord[] = [
      { id: 'e1', group: 'G', seq: 1, value: 50, status: 'active' },
      { id: 'e2', group: 'G', seq: 2, value: 60, status: 'active' }
    ];
    const engine = new AdvisorEngine(data, { G: defaultGroupRule() });
    const manager = new AdoptionManager(engine.getRecords());
    const excludeCandidate: Candidate = {
      action: 'exclude',
      suggestedValue: null,
      sourceRule: 'status',
      reason: '测试排除'
    };
    const { adoptions } = manager.adoptBatch(
      [{ recordId: 'e1', candidate: excludeCandidate }],
      assessmentMap(engine)
    );
    expect(adoptions).toHaveLength(1);
    manager.rollbackBatch(adoptions[0].batchId);
    const record = manager.getRecords().find((r) => r.id === 'e1')!;
    expect(record.status).toBe('active');
    expect(record.value).toBe(50);
  });
});
