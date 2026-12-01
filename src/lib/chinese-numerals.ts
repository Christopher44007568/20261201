/**
 * 中文金额（大写/小写）转数值。
 * 支持：壹贰叁肆伍陆柒捌玖 / 一二三四五六七八九、拾佰仟万亿、元圆角分、整正。
 */
 
const DIGITS: Record<string, number> = {
  零: 0, 〇: 0,
  壹: 1, 贰: 2, 叁: 3, 肆: 4, 伍: 5, 陆: 6, 柒: 7, 捌: 8, 玖: 9,
  一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9,
};
 
const SMALL_UNITS: Record<string, number> = { 拾: 10, 十: 10, 佰: 100, 百: 100, 仟: 1000, 千: 1000 };
const BIG_UNITS: Record<string, number> = { 万: 1e4, 萬: 1e4, 亿: 1e8, 億: 1e8 };
 
export interface ChineseAmountParse {
  /** 规范化十进制字符串（去掉多余前导/尾随零），无法解析时为 null */
  decimal: string | null;
}
 
/** 判断字符是否属于中文金额词 */
export function isChineseAmountChar(ch: string): boolean {
  return (
    ch in DIGITS ||
    ch in SMALL_UNITS ||
    ch in BIG_UNITS ||
    ch === '元' || ch === '圆' || ch === '角' || ch === '分' ||
    ch === '整' || ch === '正'
  );
}
 
function sectionToNumber(section: string): number | null {
  // 解析“万/亿”以内的片段，如 “壹佰贰拾叁”
  let total = 0;
  let current = 0;
  for (const ch of section) {
    if (ch in DIGITS) {
      current = DIGITS[ch];
    } else if (ch in SMALL_UNITS) {
      const unit = SMALL_UNITS[ch];
      total += (current === 0 ? 1 : current) * unit;
      current = 0;
    } else {
      return null;
    }
  }
  return total + current;
}
 
/**
 * 解析中文金额字符串，如 “壹佰贰拾叁万肆仟伍佰陆拾柒元捌角玖分”。
 * 返回规范化十进制字符串；非法输入返回 null。
 */
export function parseChineseAmount(input: string): ChineseAmountParse {
  let text = input.trim();
  if (!text) return { decimal: null };
 
  // 去掉末尾的 整/正
  text = text.replace(/[整正]\s*$/, '');
 
  // 拆出小数部分（角、分）
  let jiao = 0;
  let fen = 0;
  const fracMatch = text.match(/([零〇壹贰叁肆伍陆柒捌玖一二三四五六七八九])角(?:([零〇壹贰叁肆伍陆柒捌玖一二三四五六七八九])分)?|([零〇壹贰叁肆伍陆柒捌玖一二三四五六七八九])分/);
  if (fracMatch) {
    if (fracMatch[1]) jiao = DIGITS[fracMatch[1]];
    if (fracMatch[2]) fen = DIGITS[fracMatch[2]];
    if (fracMatch[3]) fen = DIGITS[fracMatch[3]];
    text = text.slice(0, fracMatch.index);
  }
 
  // 去掉“元/圆”，之前的是整数部分
  const yuanIdx = Math.max(text.lastIndexOf('元'), text.lastIndexOf('圆'));
  if (yuanIdx >= 0) text = text.slice(0, yuanIdx);
  if (!text) {
    if (fracMatch) return { decimal: normalizeDecimal(`0.${jiao}${fen}`) };
    return { decimal: null };
  }
 
  // 按 亿、万 分段
  let rest = text;
  let integer = 0;
  const yiIdx = rest.search(/[亿億]/);
  if (yiIdx >= 0) {
    const part = sectionToNumber(rest.slice(0, yiIdx));
    if (part === null) return { decimal: null };
    integer += part * 1e8;
    rest = rest.slice(yiIdx + 1);
  }
  const wanIdx = rest.search(/[万萬]/);
  if (wanIdx >= 0) {
    const head = rest.slice(0, wanIdx);
    const part = head === '' ? 1 : sectionToNumber(head);
    if (part === null) return { decimal: null };
    integer += part * 1e4;
    rest = rest.slice(wanIdx + 1);
  }
  if (rest) {
    const part = sectionToNumber(rest);
    if (part === null) return { decimal: null };
    integer += part;
  }
 
  const frac = `${jiao}${fen}`.replace(/0+$/, '');
  const decimal = frac ? `${integer}.${frac}` : `${integer}`;
  return { decimal: normalizeDecimal(decimal) };
}
 
/** 规范化十进制字符串：去前导零、去小数尾随零。等值不同写法归一为同一字符串。 */
export function normalizeDecimal(raw: string): string {
  let s = raw.trim();
  let negative = false;
  if (s.startsWith('-')) { negative = true; s = s.slice(1); }
  if (!/^\d+(\.\d+)?$/.test(s)) return raw;
  const [intRaw, fracRaw = ''] = s.split('.');
  const int = intRaw.replace(/^0+(?=\d)/, '');
  const frac = fracRaw.replace(/0+$/, '');
  const out = frac ? `${int}.${frac}` : int;
  return (negative && out !== '0' ? '-' : '') + out;
}
