import type { CheckResult, CheckType, CheckVerdict } from '../types';
import {
  compareDefinitions,
  extractAmountsEn,
  extractAmountsZh,
  extractDatesEn,
  extractDatesZh,
  extractDefinitionsEn,
  extractDefinitionsZh,
  extractNumberingEn,
  extractNumberingZh,
} from './extract';

interface Extracted {
  type: CheckType;
  label: string;
  zhValues: string[];
  enValues: string[];
  verdict: CheckVerdict;
  detail: string;
}

function verdictFromSets(zh: string[], en: string[]): CheckVerdict {
  if (zh.length === 0 && en.length === 0) return 'missing';
  const zhSet = new Set(zh);
  const enSet = new Set(en);
  if (zhSet.size === enSet.size && [...zhSet].every((v) => enSet.has(v))) {
    return 'match';
  }
  return 'mismatch';
}

function formatValues(values: string[]): string {
  return values.length ? values.join('、') : '（未检出）';
}

export function runChecks(zhText: string, enText: string): CheckResult[] {
  const specs: Extracted[] = [];

  const numberingZh = extractNumberingZh(zhText);
  const numberingEn = extractNumberingEn(enText);
  specs.push({
    type: 'numbering',
    label: '编号',
    zhValues: numberingZh,
    enValues: numberingEn,
    verdict: verdictFromSets(numberingZh, numberingEn),
    detail: `中文编号 ${formatValues(numberingZh)}；英文编号 ${formatValues(numberingEn)}`,
  });

  const amountZh = extractAmountsZh(zhText);
  const amountEn = extractAmountsEn(enText);
  specs.push({
    type: 'amount',
    label: '金额',
    zhValues: amountZh,
    enValues: amountEn,
    verdict: verdictFromSets(amountZh, amountEn),
    detail: `中文金额 ${formatValues(amountZh)}；英文金额 ${formatValues(amountEn)}`,
  });

  const dateZh = extractDatesZh(zhText);
  const dateEn = extractDatesEn(enText);
  specs.push({
    type: 'date',
    label: '日期',
    zhValues: dateZh,
    enValues: dateEn,
    verdict: verdictFromSets(dateZh, dateEn),
    detail: `中文日期 ${formatValues(dateZh)}；英文日期 ${formatValues(dateEn)}`,
  });

  const defZh = extractDefinitionsZh(zhText);
  const defEn = extractDefinitionsEn(enText);
  const defVerdict = compareDefinitions(defZh, defEn);
  specs.push({
    type: 'definition',
    label: '定义词',
    zhValues: defZh,
    enValues: defEn,
    verdict: defVerdict,
    detail:
      defVerdict === 'missing'
        ? '两侧均未检出定义词'
        : `中文定义词 ${defZh.length} 项（${formatValues(defZh)}）；英文定义词 ${defEn.length} 项（${formatValues(defEn)}）`,
  });

  return specs.map((s) => ({
    type: s.type,
    verdict: s.verdict,
    label: s.label,
    zhValues: s.zhValues,
    enValues: s.enValues,
    detail: s.detail,
  }));
}

export function unresolvedChecks(results: CheckResult[]): CheckResult[] {
  return results.filter((r) => r.verdict === 'mismatch' || r.verdict === 'missing');
}
