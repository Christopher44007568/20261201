import { fullToHalf, halfToFull } from './normalize';
import type { TransformOp, Vocab } from './types';

export interface TransformResult {
  value: string;
  steps: Array<{ op: string; before: string; after: string }>;
  error?: string;
}

function unitFactor(vocab: Vocab, unit: string): { canonical: string; factor: number } | null {
  const u = unit.toLowerCase();
  for (const [canonical, aliases] of Object.entries(vocab.units)) {
    if (canonical.toLowerCase() === u) return { canonical, factor: 1 };
    for (const [alias, factor] of Object.entries(aliases)) {
      if (alias.toLowerCase() === u) return { canonical, factor };
    }
  }
  return null;
}

export function describeOp(op: TransformOp): string {
  switch (op.kind) {
    case 'trim':
      return 'trim(去首尾空白)';
    case 'fullToHalf':
      return 'fullToHalf(全角转半角)';
    case 'halfToFull':
      return 'halfToFull(半角转全角)';
    case 'case':
      return op.mode === 'upper' ? 'toUpperCase' : 'toLowerCase';
    case 'toNumber':
      return 'toNumber(数值化)';
    case 'toDate':
      return `toDate(${op.format})`;
    case 'unit':
      return `unit(${op.from} -> ${op.to})`;
    case 'map':
      return 'map(字典映射)';
  }
}

export function applyChain(
  input: string,
  chain: TransformOp[],
  vocab: Vocab,
): TransformResult {
  let value = input;
  const steps: TransformResult['steps'] = [];
  for (const op of chain) {
    const before = value;
    switch (op.kind) {
      case 'trim':
        value = value.trim();
        break;
      case 'fullToHalf':
        value = fullToHalf(value);
        break;
      case 'halfToFull':
        value = halfToFull(value);
        break;
      case 'case':
        value = op.mode === 'upper' ? value.toUpperCase() : value.toLowerCase();
        break;
      case 'toNumber': {
        const n = Number(fullToHalf(value).replace(/[,\s]/g, ''));
        if (Number.isNaN(n)) return { value, steps, error: `无法将「${value}」转换为数值` };
        value = String(n);
        break;
      }
      case 'toDate': {
        const normalized = fullToHalf(value).trim();
        const m = normalized.match(/^(\d{4})[-/年.](\d{1,2})[-/月.](\d{1,2})日?$/);
        if (!m) return { value, steps, error: `无法解析日期「${value}」` };
        const [, y, mo, d] = m;
        value = op.format
          .replace('YYYY', y)
          .replace('MM', mo.padStart(2, '0'))
          .replace('DD', d.padStart(2, '0'));
        break;
      }
      case 'unit': {
        const from = unitFactor(vocab, op.from);
        const to = unitFactor(vocab, op.to);
        if (!from || !to || from.canonical !== to.canonical) {
          return { value, steps, error: `不支持单位换算 ${op.from} -> ${op.to}` };
        }
        const n = Number(value);
        if (Number.isNaN(n)) return { value, steps, error: `单位换算前需先数值化(当前「${value}」)` };
        const converted = (n * from.factor) / to.factor;
        value = String(Math.round(converted * 1e6) / 1e6);
        break;
      }
      case 'map': {
        value = op.dict[value] ?? op.dict[value.toLowerCase()] ?? value;
        break;
      }
    }
    steps.push({ op: describeOp(op), before, after: value });
  }
  return { value, steps };
}
