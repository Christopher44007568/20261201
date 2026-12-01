import { describe, expect, it } from 'vitest';
import type { FieldRow, Hit } from './types';
import { buildFieldRows } from './fields';
import { makeFingerprint } from './engine';

const baseHit = (overrides: Partial<Hit>): Hit => ({
  id: 'h',
  docId: 'd',
  fieldKey: 'amount',
  value: '100',
  snippet: '100',
  sectionIndex: 1,
  start: 0,
  end: 1,
  sources: [{ ruleId: 'r1', ruleName: 'R1', priority: 10, rank: 1 }],
  winnerRuleId: 'r1',
  status: 'pending',
  editedValue: null,
  note: '',
  fingerprint: '',
  ...overrides
});

describe('字段表聚合', () => {
  it('误判记录不进入字段表，人工修改值优先', () => {
    const good = baseHit({
      id: 'good',
      value: '480000',
      editedValue: '48万元',
      status: 'confirmed',
      fingerprint: makeFingerprint({
        fieldKey: 'amount',
        sectionIndex: 1,
        start: 0,
        end: 1,
        snippet: '100'
      })
    });
    const bad = baseHit({
      id: 'bad',
      value: '999',
      status: 'false_positive',
      start: 5,
      end: 6,
      fingerprint: 'bad'
    });
    const rows = buildFieldRows([good, bad], new Map());
    const amount = rows.find((row) => row.fieldKey === 'amount')!;
    expect(amount.value).toBe('48万元');
    expect(amount.status).toBe('confirmed');
  });

  it('手动覆盖优先于自动选择', () => {
    const override: FieldRow = {
      fieldKey: 'amount',
      hitId: null,
      value: '一口价 1 元',
      status: 'confirmed',
      sourceRuleId: null,
      sectionIndex: null,
      manuallySet: true
    };
    const rows = buildFieldRows([baseHit({ fingerprint: 'x' })], new Map([['amount', override]]));
    expect(rows.find((row) => row.fieldKey === 'amount')!.value).toBe('一口价 1 元');
    expect(rows.find((row) => row.fieldKey === 'term')!.value).toBe('');
  });
});
