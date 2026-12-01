import { isChineseAmountChar, normalizeDecimal, parseChineseAmount } from './chinese-numerals';
import type { AmountKind, AmountMention, AmountRole, Section, TaxRateMention } from './types';
 
/** 币种词表：符号/代码/中文名 → 标准币种 */
const CURRENCY_MARKERS: Array<[RegExp, string]> = [
  [/人民币|RMB|CNY|¥|￥/i, 'CNY'],
  [/美元|美金|USD|US\$|\$/i, 'USD'],
  [/欧元|EUR|€/i, 'EUR'],
  [/英镑|GBP|£/i, 'GBP'],
  [/日元|日圆|JPY/i, 'JPY'],
  [/港币|港元|HKD|HK\$/i, 'HKD'],
];
 
const CURRENCY_PREFIX = /(?:人民币|美元|美金|欧元|英镑|日元|日圆|港币|港元|RMB|CNY|USD|EUR|GBP|JPY|HKD|US\$|HK\$|¥|￥|\$|€|£)\s*/i;
 
/** 阿拉伯数字金额：可选币种前缀 + 数字（千分位）+ 可选单位 */
const ARABIC_RE = new RegExp(
  `(?:${CURRENCY_PREFIX.source})?(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)\\s*(亿元|万元|亿|万|元)?`,
  'gi',
);
 
const UNIT_SHIFT: Record<string, number> = { 元: 0, 万: 4, 亿: 8, 万元: 4, 亿元: 8 };
 
const ROLE_KEYWORDS: Array<[RegExp, AmountRole]> = [
  [/价税合计|含税总金额|含税总价|含税金额|含税价|总计\(含税\)|合计\(含税\)/, 'gross'],
  [/税额|税金|增值税额|销项税额/, 'tax'],
  [/合同金额|合同总价|合同总额|合同价款|总金额|总价款|合同款|不含税金额|不含税总价|不含税价|价款|合同价/, 'principal'],
];
 
const TAX_RATE_RE = /(?:税率|增值税率|征收率|适用税率|税率为|税率\s*[:：]?)\s*(\d{1,2}(?:\.\d+)?)\s*%|(\d{1,2}(?:\.\d+)?)\s*%\s*(?:的)?(?:增值税)?税率/g;
 
/** 十进制字符串右移小数点（×10^places），保持精确 */
export function shiftDecimal(decimal: string, places: number): string {
  const neg = decimal.startsWith('-');
  const s = neg ? decimal.slice(1) : decimal;
  const [int, frac = ''] = s.split('.');
  const digits = int + frac;
  const point = int.length + places;
  let out: string;
  if (point >= digits.length) {
    out = digits + '0'.repeat(point - digits.length);
  } else if (point <= 0) {
    out = '0.' + '0'.repeat(-point) + digits;
  } else {
    out = digits.slice(0, point) + '.' + digits.slice(point);
  }
  return normalizeDecimal((neg ? '-' : '') + out);
}
 
function detectCurrency(text: string): string | null {
  for (const [re, code] of CURRENCY_MARKERS) {
    if (re.test(text)) return code;
  }
  return null;
}
 
/**
 * 角色判定：标签通常出现在金额之前，取“前文中最靠近金额”的关键词；
 * 前文没有时再退到后文（如 “100万元（价税合计）”）。
 */
function detectRole(before: string, afterRaw: string): AmountRole {
  // 后文只在同一行内有效，避免表格下一行的标签串扰
  const nl = afterRaw.search(/[\n\r。；;]/);
  const after = nl >= 0 ? afterRaw.slice(0, nl) : afterRaw;
  let bestRole: AmountRole = 'other';
  let bestPos = -1;
  for (const [re, role] of ROLE_KEYWORDS) {
    const g = new RegExp(re.source, 'g');
    let m: RegExpExecArray | null;
    while ((m = g.exec(before)) !== null) {
      const end = m.index + m[0].length;
      if (end > bestPos) {
        bestPos = end;
        bestRole = role;
      }
    }
  }
  if (bestRole !== 'other') return bestRole;
  let firstPos = Infinity;
  for (const [re, role] of ROLE_KEYWORDS) {
    const m = after.match(re);
    if (m && m.index !== undefined && m.index < firstPos) {
      firstPos = m.index;
      bestRole = role;
    }
  }
  return bestRole;
}
 
function contextAround(text: string, start: number, end: number, radius = 16): string {
  return text.slice(Math.max(0, start - radius), Math.min(text.length, end + radius));
}
 
let seq = 0;
function nextId(): string {
  return `m${++seq}`;
}
 
/** 从单个区域文本中抽取金额与税率 */
export function parseSection(text: string, section: Section): { amounts: AmountMention[]; taxRates: TaxRateMention[] } {
  const amounts: AmountMention[] = [];
  const taxRates: TaxRateMention[] = [];
  const occupied: Array<[number, number]> = [];
  const isFree = (s: number, e: number) => !occupied.some(([a, b]) => s < b && e > a);
 
  // 1) 中文大写/小写金额
  let runStart = -1;
  const flush = (end: number) => {
    if (runStart < 0) return;
    const raw = text.slice(runStart, end);
    runStart = -1;
    if (!/[元圆角分整正]/.test(raw) || !/[壹贰叁肆伍陆柒捌玖一二三四五六七八九两]/.test(raw)) return;
    const { decimal } = parseChineseAmount(raw);
    if (decimal === null) return;
    const before = text.slice(Math.max(0, runStartOf(text, end - raw.length) - 8), end - raw.length);
    const currency = detectCurrency(before) ?? 'CNY';
    const kind: AmountKind = /[壹贰叁肆伍陆柒捌玖拾佰仟萬億]/.test(raw) ? 'chinese-upper' : 'chinese-lower';
    const start = end - raw.length;
    const ctx = contextAround(text, start, end);
    amounts.push({
      id: nextId(), raw, decimal, value: Number(decimal), currency, kind,
      section,
      role: detectRole(text.slice(Math.max(0, start - 48), start), text.slice(end, end + 12)),
      context: ctx,
    });
    occupied.push([start, end]);
  };
  for (let i = 0; i < text.length; i++) {
    if (isChineseAmountChar(text[i])) {
      if (runStart < 0) runStart = i;
    } else {
      flush(i);
    }
  }
  flush(text.length);
 
  // 2) 阿拉伯数字金额
  ARABIC_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ARABIC_RE.exec(text)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    if (!isFree(start, end)) continue;
    const unit = m[2] ?? '';
    // 没有币种/单位修饰的裸数字且不像金额（如编号、日期片段）则跳过
    const hasMarker = CURRENCY_PREFIX.test(m[0]) || unit !== '';
    if (!hasMarker) continue;
    if (unit === '' && !/[元]/.test(m[0]) && !CURRENCY_PREFIX.test(m[0])) continue;
    const base = normalizeDecimal(m[1].replace(/,/g, ''));
    const decimal = shiftDecimal(base, UNIT_SHIFT[unit] ?? 0);
    const currency = detectCurrency(m[0]) ?? detectCurrency(contextAround(text, start, end, 12)) ?? 'CNY';
    const ctx = contextAround(text, start, end);
    amounts.push({
      id: nextId(), raw: m[0].trim(), decimal, value: Number(decimal), currency,
      kind: 'arabic', section,
      role: detectRole(text.slice(Math.max(0, start - 48), start), text.slice(end, end + 12)),
      context: ctx,
    });
    occupied.push([start, end]);
  }
 
  // 3) 税率
  TAX_RATE_RE.lastIndex = 0;
  while ((m = TAX_RATE_RE.exec(text)) !== null) {
    const pct = m[1] ?? m[2];
    taxRates.push({
      id: nextId(), raw: m[0], rate: Number(pct) / 100,
      section, context: contextAround(text, m.index, m.index + m[0].length),
    });
  }
 
  return { amounts, taxRates };
}
 
function runStartOf(text: string, end: number): number {
  let i = end;
  while (i > 0 && isChineseAmountChar(text[i - 1])) i--;
  return i;
}
 
export interface ContractText {
  body: string;
  table: string;
  attachment: string;
}
 
export function parseContract(input: ContractText) {
  const sections: Section[] = ['body', 'table', 'attachment'];
  const amounts: AmountMention[] = [];
  const taxRates: TaxRateMention[] = [];
  for (const section of sections) {
    const r = parseSection(input[section] ?? '', section);
    amounts.push(...r.amounts);
    taxRates.push(...r.taxRates);
  }
  return { amounts, taxRates };
}
