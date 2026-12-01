import type { FieldDef, FieldKey, FieldRow, Hit } from './types';

export const FIELD_DEFS: FieldDef[] = [
  { key: 'amount', label: '合同金额', unit: '元' },
  { key: 'term', label: '合同期限', unit: '' },
  { key: 'termination', label: '终止条款', unit: '' }
];

export const FIELD_LABEL: Record<FieldKey, string> = Object.fromEntries(
  FIELD_DEFS.map((def) => [def.key, def.label])
) as Record<FieldKey, string>;

export function buildFieldRows(hits: Hit[], manualOverrides: Map<FieldKey, FieldRow>): FieldRow[] {
  return FIELD_DEFS.map((def) => {
    const override = manualOverrides.get(def.key);
    if (override) return { ...override };

    const candidates = hits
      .filter((hit) => hit.fieldKey === def.key && hit.status !== 'false_positive')
      .sort((a, b) => {
        const rank = (status: Hit['status']) =>
          status === 'confirmed' ? 0 : status === 'pending' ? 1 : 2;
        const diff = rank(a.status) - rank(b.status);
        if (diff !== 0) return diff;
        return a.sources[0]?.rank === b.sources[0]?.rank
          ? a.start - b.start
          : (a.sources[0]?.rank ?? 99) - (b.sources[0]?.rank ?? 99);
      });

    const best = candidates[0];
    if (!best) {
      return {
        fieldKey: def.key,
        hitId: null,
        value: '',
        status: 'pending',
        sourceRuleId: null,
        sectionIndex: null,
        manuallySet: false
      };
    }

    return {
      fieldKey: def.key,
      hitId: best.id,
      value: best.editedValue ?? best.value,
      status: best.status,
      sourceRuleId: best.winnerRuleId,
      sectionIndex: best.sectionIndex,
      manuallySet: false
    };
  });
}
