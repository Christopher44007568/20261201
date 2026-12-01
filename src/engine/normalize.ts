/** 全角 -> 半角(ASCII 区间 + 常用全角标点/空格) */
export function fullToHalf(input: string): string {
  let out = '';
  for (const ch of input) {
    const code = ch.codePointAt(0)!;
    if (code === 0x3000) out += ' ';
    else if (code >= 0xff01 && code <= 0xff5e) out += String.fromCodePoint(code - 0xfee0);
    else out += ch;
  }
  return out;
}

export function halfToFull(input: string): string {
  let out = '';
  for (const ch of input) {
    const code = ch.codePointAt(0)!;
    if (ch === ' ') out += '　';
    else if (code >= 0x21 && code <= 0x7e) out += String.fromCodePoint(code + 0xfee0);
    else out += ch;
  }
  return out;
}

export function detectLang(s: string): 'zh' | 'en' | 'mixed' | 'other' {
  const hasZh = /[一-鿿]/.test(s);
  const hasEn = /[a-zA-Z]/.test(s);
  if (hasZh && hasEn) return 'mixed';
  if (hasZh) return 'zh';
  if (hasEn) return 'en';
  return 'other';
}

/**
 * 归一化:全半角统一、小写、去除空白与标点、去除常见括号注释。
 * 用于表头/别名的等价比较。
 */
export function normalize(raw: string): string {
  let s = fullToHalf(raw).toLowerCase();
  s = s.replace(/[([{（【][^)\]}）】]*[)\]}）】]/g, ' ');
  s = s.replace(/[\s\-_./\\:：,，;；*#@!！?？'"`~|^]+/g, '');
  return s;
}

/** 分词(用于模糊匹配):按驼峰、下划线、空格、中英边界切分 */
export function tokenize(raw: string): string[] {
  const s = fullToHalf(raw)
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Za-z])([一-鿿])/g, '$1 $2')
    .replace(/([一-鿿])([A-Za-z])/g, '$1 $2');
  return s
    .toLowerCase()
    .split(/[^a-z0-9一-鿿]+/)
    .filter(Boolean);
}
