import { describe, expect, it } from 'vitest';
import { buildSampleDoc, DEFAULT_RULES } from '../data/sample';
import { runRules } from './engine';
import { recalcAll, recalcSectionRangeChange } from './merge';

describe('规则引擎', () => {
  it('按字段产出命中并提取捕获组', () => {
    const doc = buildSampleDoc();
    const { hits, compileErrors } = runRules(doc, DEFAULT_RULES);
    expect(compileErrors).toEqual([]);
    const amount = hits.find((hit) => hit.fieldKey === 'amount');
    expect(amount).toBeTruthy();
    expect(amount!.value.replace(/[,，]/g, '')).toBe('480000.00');
    const term = hits.find((hit) => hit.winnerRuleId === 'rule-term-duration');
    expect(term!.value).toContain('2026');
    const termination = hits.find((hit) => hit.winnerRuleId === 'rule-termination-clause');
    expect(termination!.snippet).toContain('解除');
  });

  it('重叠命中显示优先顺序与全部命中来源', () => {
    const doc = buildSampleDoc();
    const { hits } = runRules(doc, DEFAULT_RULES);
    const amount = hits.find((hit) => hit.fieldKey === 'amount')!;
    expect(amount.sources.length).toBeGreaterThanOrEqual(2);
    expect(amount.sources[0].rank).toBe(1);
    expect(amount.winnerRuleId).toBe('rule-amount-primary');
    const priorities = amount.sources.map((source) => source.priority);
    expect([...priorities]).toEqual([...priorities].sort((a, b) => a - b));
  });

  it('章节范围变化只重算受影响章节且保留复核状态', () => {
    const doc = buildSampleDoc();
    const initial = runRules(doc, DEFAULT_RULES).hits;
    const target = initial.find((hit) => hit.fieldKey === 'amount')!;
    target.status = 'confirmed';
    target.editedValue = '48万元';
    const termHit = initial.find((hit) => hit.fieldKey === 'term')!;
    termHit.status = 'false_positive';
    termHit.note = '测试标记';

    const changedRule = DEFAULT_RULES.find((rule) => rule.id === 'rule-amount-primary')!;
    const oldRange = changedRule.sectionRange;
    const updatedRule: typeof changedRule = {
      ...changedRule,
      sectionRange: { start: 1, end: 3 }
    };
    const rules = DEFAULT_RULES.map((rule) => (rule.id === changedRule.id ? updatedRule : rule));

    const result = recalcSectionRangeChange(doc, rules, updatedRule, oldRange, initial);
    expect(result.affectedSections).toEqual(expect.arrayContaining([1, 2, 3]));

    const termAfter = result.hits.find((hit) => hit.fingerprint === termHit.fingerprint);
    expect(termAfter?.status).toBe('false_positive');
    expect(termAfter?.note).toBe('测试标记');

    const amountAfter = result.hits.find((hit) => hit.fingerprint === target.fingerprint);
    expect(amountAfter?.status).toBe('confirmed');
    expect(amountAfter?.editedValue).toBe('48万元');
  });

  it('全量重算通过指纹保留复核状态', () => {
    const doc = buildSampleDoc();
    const initial = runRules(doc, DEFAULT_RULES).hits;
    const target = initial[0];
    target.status = 'confirmed';
    const renamed = DEFAULT_RULES.map((rule) =>
      rule.id === target.winnerRuleId ? { ...rule, name: '改名后的规则' } : rule
    );
    const result = recalcAll(doc, renamed, initial);
    const kept = result.hits.find((hit) => hit.fingerprint === target.fingerprint);
    expect(kept?.status).toBe('confirmed');
  });

  it('人工修改提取值后重算仍保留改值与误判标记', () => {
    const doc = buildSampleDoc();
    const initial = runRules(doc, DEFAULT_RULES).hits;
    const amount = initial.find((hit) => hit.winnerRuleId === 'rule-amount-primary')!;
    amount.status = 'confirmed';
    amount.editedValue = '人民币肆拾捌万元整';
    const keywordHit = initial.find((hit) => hit.winnerRuleId === 'rule-termination-keyword')!;
    keywordHit.status = 'false_positive';

    const toggled = DEFAULT_RULES.map((rule) =>
      rule.id === 'rule-term-keyword' ? { ...rule, enabled: false } : rule
    );
    const result = recalcAll(doc, toggled, initial);

    const keptAmount = result.hits.find((hit) => hit.fingerprint === amount.fingerprint);
    expect(keptAmount?.editedValue).toBe('人民币肆拾捌万元整');
    expect(keptAmount?.status).toBe('confirmed');
    const keptFp = result.hits.find((hit) => hit.fingerprint === keywordHit.fingerprint);
    expect(keptFp?.status).toBe('false_positive');
  });
});
