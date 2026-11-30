const DIGITS: Record<string, number> = {
  零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5,
  六: 6, 七: 7, 八: 8, 九: 9,
};
const UNITS: Record<string, number> = { 十: 10, 百: 100, 千: 1000 };

/** 将中文数字或阿拉伯数字字符串解析为整数，失败返回 null。 */
export function parseNumber(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  if (/^\d+$/.test(s)) {
    const n = Number(s);
    return Number.isSafeInteger(n) && n >= 0 ? n : null;
  }
  if (!/^[零一二两三四五六七八九十百千]+$/.test(s)) return null;
  let total = 0;
  let section = 0;
  for (const ch of s) {
    if (ch in DIGITS) {
      section = DIGITS[ch];
    } else if (ch in UNITS) {
      const unit = UNITS[ch];
      // 处理“十”开头（如“十条”=10）
      total += (section === 0 ? 1 : section) * unit;
      section = 0;
    } else {
      return null;
    }
  }
  return total + section;
}

const CN_DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

/** 将非负整数转换为中文数字（支持 0-9999，覆盖常见条款编号）。 */
export function toChineseNumeral(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 9999) {
    throw new RangeError(`不支持的中文数字转换: ${n}`);
  }
  if (n === 0) return '零';
  const units = ['', '十', '百', '千'];
  const chars = String(n).split('').map(Number);
  let out = '';
  let zeroPending = false;
  for (let i = 0; i < chars.length; i++) {
    const d = chars[i];
    const unit = units[chars.length - 1 - i];
    if (d === 0) {
      zeroPending = out !== '';
    } else {
      if (zeroPending) out += '零';
      zeroPending = false;
      // 10-19 简写为“十X”
      if (!(d === 1 && unit === '十' && out === '')) out += CN_DIGITS[d];
      out += unit;
    }
  }
  return out;
}
