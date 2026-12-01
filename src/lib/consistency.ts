import { parseContract, type ContractText } from './parser';
import type { AmountMention, AmountRole, CheckReport, Issue } from './types';
import { ROLE_LABELS } from './types';
 
export interface CheckOptions {
  /** 用户修改后的主金额（规范化十进制）。提供时以其为准重新校验依赖项 */
  principalOverride?: { decimal: string; currency: string } | null;
}
 
const TOLERANCE = 0.005; // 容忍到“分”位的四舍五入
 
function groupByRoleCurrency(amounts: AmountMention[]): Map<string, AmountMention[]> {
  const map = new Map<string, AmountMention[]>();
  for (const a of amounts) {
    const key = `${a.role}|${a.currency}`;
    const list = map.get(key) ?? [];
    list.push(a);
    map.set(key, list);
  }
  return map;
}
 
function distinctDecimals(list: AmountMention[]): string[] {
  return [...new Set(list.map((a) => a.decimal))];
}
 
function describe(m: AmountMention): string {
  return `“${m.raw}”(=${m.decimal} ${m.currency})`;
}
 
/** 同一角色+币种组内的一致性检查 */
function checkGroup(role: AmountRole, currency: string, list: AmountMention[], issues: Issue[]): void {
  if (list.length < 2) return;
  const values = distinctDecimals(list);
  const raws = new Set(list.map((a) => a.raw));
 
  if (values.length === 1) {
    if (raws.size > 1) {
      issues.push({
        severity: 'info',
        code: 'FORMAT_ONLY_DIFF',
        message: `${ROLE_LABELS[role]}存在多种写法但数值一致（${values[0]} ${currency}）：${list.map((a) => `“${a.raw}”`).join('、')}。小数格式/大小写差异不计为金额变化。`,
        mentionIds: list.map((a) => a.id),
      });
    }
    return;
  }
 
  const hasUpper = list.some((a) => a.kind === 'chinese-upper');
  const hasArabic = list.some((a) => a.kind === 'arabic');
  const code = hasUpper && hasArabic ? 'UPPERCASE_MISMATCH' : 'ROLE_VALUE_MISMATCH';
  issues.push({
    severity: 'error',
    code,
    message: `${ROLE_LABELS[role]}（${currency}）存在 ${values.length} 种不同数值：${list.map(describe).join('；')}`,
    mentionIds: list.map((a) => a.id),
  });
}
 
/** 依赖校验：税额 = 主金额 × 税率；价税合计 = 主金额 × (1 + 税率) */
function checkDependencies(
  principal: { decimal: string; currency: string },
  amounts: AmountMention[],
  rates: number[],
  issues: Issue[],
  overridden: boolean,
): void {
  const p = Number(principal.decimal);
  const rate = rates[0];
  if (rate === undefined) return;
 
  const expectations: Array<{ role: AmountRole; expected: number; label: string }> = [
    { role: 'tax', expected: p * rate, label: '税额' },
    { role: 'gross', expected: p * (1 + rate), label: '价税合计' },
  ];
 
  for (const exp of expectations) {
    const actuals = amounts.filter((a) => a.role === exp.role && a.currency === principal.currency);
    if (actuals.length === 0) continue;
    const stale = actuals.filter((a) => Math.abs(Number(a.decimal) - exp.expected) > TOLERANCE);
    const prefix = overridden ? '主金额已修改，依赖项重新校验：' : '';
    if (stale.length > 0) {
      issues.push({
        severity: 'error',
        code: 'DEPENDENCY_STALE',
        message: `${prefix}${exp.label}应为 ${exp.expected.toFixed(2)} ${principal.currency}（主金额 ${principal.decimal} × ${exp.role === 'tax' ? `税率 ${(rate * 100).toFixed(2)}%` : `(1+税率 ${(rate * 100).toFixed(2)}%)`}），但发现 ${stale.map(describe).join('；')}`,
        mentionIds: stale.map((a) => a.id),
      });
    } else {
      issues.push({
        severity: 'info',
        code: 'DEPENDENCY_OK',
        message: `${prefix}${exp.label}与主金额、税率推算结果 ${exp.expected.toFixed(2)} ${principal.currency} 一致。`,
        mentionIds: actuals.map((a) => a.id),
      });
    }
  }
}
 
function pickPrincipal(amounts: AmountMention[]): { decimal: string; currency: string } | null {
  const candidates = amounts.filter((a) => a.role === 'principal');
  if (candidates.length === 0) return null;
  // 按币种分组，取提及最多的币种；同币种内取出现次数最多的数值
  const byCurrency = groupByRoleCurrency(candidates);
  let best: { decimal: string; currency: string } | null = null;
  let bestCount = -1;
  for (const [key, list] of byCurrency) {
    const counts = new Map<string, number>();
    for (const a of list) counts.set(a.decimal, (counts.get(a.decimal) ?? 0) + 1);
    const [decimal, count] = [...counts.entries()].sort((x, y) => y[1] - x[1] || Number(y[0]) - Number(x[0]))[0];
    if (count > bestCount) {
      bestCount = count;
      best = { decimal, currency: key.split('|')[1] };
    }
  }
  return best;
}
 
export function checkContract(input: ContractText, options: CheckOptions = {}): CheckReport {
  const { amounts, taxRates } = parseContract(input);
  const issues: Issue[] = [];
 
  // 1) 同角色同币种分组比对（大小写、格式差异）
  const groups = groupByRoleCurrency(amounts);
  for (const [key, list] of groups) {
    const [role, currency] = key.split('|') as [AmountRole, string];
    checkGroup(role, currency, list, issues);
  }
 
  // 2) 同角色跨币种提示
  const roles = [...new Set(amounts.map((a) => a.role))].filter((r) => r !== 'other');
  for (const role of roles) {
    const currencies = [...new Set(amounts.filter((a) => a.role === role).map((a) => a.currency))];
    if (currencies.length > 1) {
      issues.push({
        severity: 'warning',
        code: 'CURRENCY_MISMATCH',
        message: `${ROLE_LABELS[role]}出现多个币种（${currencies.join('、')}），请确认是否指向同一笔金额。`,
        mentionIds: amounts.filter((a) => a.role === role).map((a) => a.id),
      });
    }
  }
 
  // 3) 税率一致性
  const rateValues = [...new Set(taxRates.map((t) => t.rate))];
  if (rateValues.length > 1) {
    issues.push({
      severity: 'error',
      code: 'TAX_RATE_MISMATCH',
      message: `发现多个不同税率：${rateValues.map((r) => `${(r * 100).toFixed(2)}%`).join('、')}`,
      mentionIds: taxRates.map((t) => t.id),
    });
  }
 
  // 4) 主金额与依赖项（税额、价税合计）
  const principal = options.principalOverride ?? pickPrincipal(amounts);
  if (principal) {
    checkDependencies(principal, amounts, rateValues, issues, options.principalOverride != null);
  }
 
  const order = { error: 0, warning: 1, info: 2 } as const;
  issues.sort((a, b) => order[a.severity] - order[b.severity]);
  return { amounts, taxRates, issues, principal };
}
