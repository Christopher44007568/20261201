import { describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { advisorStore } from '../src/lib/stores/advisorStore';

describe('advisorStore 工作流', () => {
  it('初始状态包含全部组评估与示例记录', () => {
    advisorStore.resetSample();
    const state = get(advisorStore);
    expect(state.records.length).toBeGreaterThan(0);
    expect(Object.keys(state.assessments)).toHaveLength(state.records.length);
    expect(state.notice).toContain('示例');
  });

  it('修改 A 组阈值只影响 A 组记录，B 组评估版本不变', () => {
    advisorStore.resetSample();
    const before = get(advisorStore);
    const bVersionBefore = before.assessments['b1'].version;
    const rule = before.rules['A组'];
    advisorStore.updateGroupRule('A组', { ...rule, upperLimit: 50 });
    const after = get(advisorStore);
    expect(after.lastChangedGroup).toBe('A组');
    expect(after.lastAffectedIds.every((id) => after.records.find((r) => r.id === id)?.group === 'A组')).toBe(true);
    expect(after.assessments['b1'].version).toBe(bVersionBefore);
  });

  it('批量采纳后数量、审计与回滚闭环一致', () => {
    advisorStore.resetSample();
    const state = get(advisorStore);
    const first = Object.values(state.assessments).find((a) => a.candidates.length > 0)!;
    advisorStore.adoptSelected(new Map([[first.recordId, first.candidates[0]]]));

    const adopted = get(advisorStore);
    expect(adopted.adoptedIds).toContain(first.recordId);
    expect(adopted.adoptions).toHaveLength(1);

    advisorStore.runAudit();
    const audited = get(advisorStore);
    expect(audited.auditReport?.ok).toBe(true);
    expect(audited.auditReport?.adoptedCount).toBe(1);

    const batchId = adopted.adoptions[0].batchId;
    advisorStore.rollbackBatch(batchId);
    const rolledBack = get(advisorStore);
    expect(rolledBack.adoptions).toHaveLength(0);
    expect(rolledBack.adoptedIds).not.toContain(first.recordId);
  });
});
