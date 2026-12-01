import type { ChangeItem } from '../data/types.js';

/** 所有高风险变更均已确认时才允许发布 */
export function canPublish(changes: ChangeItem[], confirmed: ReadonlySet<string>): boolean {
  return changes.every((c) => c.risk !== 'high' || confirmed.has(c.id));
}

export function highRiskChanges(changes: ChangeItem[]): ChangeItem[] {
  return changes.filter((c) => c.risk === 'high');
}

export function unconfirmedHighRisk(
  changes: ChangeItem[],
  confirmed: ReadonlySet<string>
): ChangeItem[] {
  return highRiskChanges(changes).filter((c) => !confirmed.has(c.id));
}
