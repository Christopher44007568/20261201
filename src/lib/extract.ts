const CN_DIGITS: Record<string, number> = {
  零: 0,
  '〇': 0,
  '○': 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};

/** Parse simple Chinese numerals up to 9999, including 万/亿 units. */
export function chineseNumber(raw: string): number | null {
  let value = upperToSimple(raw);
  let multiplier = 1;
  if (value.includes('亿')) {
    multiplier *= 100_000_000;
    value = value.replace('亿', '');
  }
  if (value.includes('万')) {
    multiplier *= 10_000;
    value = value.replace('万', '');
  }
  if (!value) return multiplier;
  if (/^\d+(\.\d+)?$/.test(value)) return Number(value) * multiplier;

  let section = 0;
  let digit = 0;
  for (const char of value) {
    if (char in CN_DIGITS) {
      digit = CN_DIGITS[char];
    } else if (char === '十') {
      section += (digit || 1) * 10;
      digit = 0;
    } else if (char === '百') {
      section += digit * 100;
      digit = 0;
    } else if (char === '千') {
      section += digit * 1000;
      digit = 0;
    } else {
      return null;
    }
  }
  return (section + digit) * multiplier;
}

const CN_UPPER: Record<string, string> = {
  壹: '一',
  贰: '二',
  叁: '三',
  肆: '四',
  伍: '五',
  陆: '六',
  柒: '七',
  捌: '八',
  玖: '九',
  拾: '十',
  佰: '百',
  仟: '千',
  萬: '万',
  億: '亿',
};

function upperToSimple(raw: string): string {
  return raw.replace(/[壹贰叁肆伍陆柒捌玖拾佰仟萬億]/g, (c) => CN_UPPER[c]);
}

function unique(values: string[]): string[] {
  return [...new Set(values)].sort();
}

// ---------------------------------------------------------------------------
// Clause numbering
// ---------------------------------------------------------------------------

const ORDINAL_WORDS: Record<string, number> = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
  tenth: 10,
  eleventh: 11,
  twelfth: 12,
  thirteenth: 13,
  fourteenth: 14,
  fifteenth: 15,
  sixteenth: 16,
  seventeenth: 17,
  eighteenth: 18,
  nineteenth: 19,
  twentieth: 20,
};

export function extractNumberingZh(text: string): string[] {
  const found: string[] = [];
  const re = /第([一二三四五六七八九十百零\d]+)(条|章|节|款|项|部分)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const num = /^\d+$/.test(match[1]) ? Number(match[1]) : chineseNumber(match[1]);
    if (num !== null) found.push(`${num}`);
  }
  return unique(found);
}

// ---------------------------------------------------------------------------
// Defined terms
// ---------------------------------------------------------------------------

/** English: double-quoted terms and parenthetical short-form definitions. */
export function extractDefinitionsEn(text: string): string[] {
  const found: string[] = [];
  let match: RegExpExecArray | null;
  const quoteRe = /[“"]([^”"]{1,60})[”"]/g;
  while ((match = quoteRe.exec(text))) found.push(match[1].trim());

  const abbrevRe = /\((?:hereinafter\s+)?(?:referred\s+to\s+as\s+)?(?:the\s+)?[“"]([^””"]{1,60})[”"]\)/gi;
  while ((match = abbrevRe.exec(text))) found.push(match[1].trim());

  return unique(found.filter(Boolean));
}

/** Chinese: 「…」, “…” and （以下简称“…”） patterns. */
export function extractDefinitionsZh(text: string): string[] {
  const found: string[] = [];
  let match: RegExpExecArray | null;
  const bracketRe = /[「“"]([^」”"]{1,60})[」”"]/g;
  while ((match = bracketRe.exec(text))) found.push(match[1].trim());

  const abbrevRe = /（[^（）]*?简称[“"]([^”"]{1,60})[”"][^（）]*?）/g;
  while ((match = abbrevRe.exec(text))) found.push(match[1].trim());

  return unique(found.filter(Boolean));
}

/**
 * Defined terms use different surface forms across languages, so structure is
 * compared: both sides must contain the same number of defined terms.
 */
export function compareDefinitions(zh: string[], en: string[]): 'match' | 'mismatch' | 'missing' {
  if (zh.length === 0 && en.length === 0) return 'missing';
  if (zh.length !== en.length) return 'mismatch';
  return 'match';
}

// ---------------------------------------------------------------------------
// Monetary amounts (normalized to a canonical numeric string)
// ---------------------------------------------------------------------------

const CN_NUM = '[零一二两三四五六七八九十百千万亿壹贰叁肆伍陆柒捌玖拾佰仟萬億]+';

/** Parse digit-by-digit Chinese years such as 二〇二六 -> 2026. */
export function chineseYear(raw: string): number | null {
  const digits = upperToSimple(raw)
    .replace(/[〇○]/g, '零')
    .split('')
    .map((char) => CN_DIGITS[char]);
  if (digits.some((d) => d === undefined)) return null;
  return Number(digits.join(''));
}

export function extractAmountsZh(text: string): string[] {
  const found: number[] = [];
  const push = (n: number | null) => {
    if (n !== null && Number.isFinite(n)) found.push(Math.round(n * 100) / 100);
  };

  let match: RegExpExecArray | null;
  const digitRe = /(?:人民币|RMB|CNY|美元|美金|USD|欧元|EUR|港元|HKD)?\s*(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*(万元|亿元|万人民币|亿人民币|元)/gi;
  while ((match = digitRe.exec(text))) {
    const num = Number(match[1].replace(/,/g, ''));
    if (Number.isNaN(num)) continue;
    const unit = match[2];
    push(unit.includes('亿') ? num * 1e8 : unit.includes('万') ? num * 1e4 : num);
  }

  const cnRe = new RegExp(
    `(?:人民币|RMB|CNY|美元|美金|USD)?\\s*((?=[零一二两三四五六七八九壹贰叁肆伍陆柒捌玖])${CN_NUM})\\s*(元整|万元|亿元|元)`,
    'g',
  );
  while ((match = cnRe.exec(text))) {
    push(chineseNumber(upperToSimple(match[1])));
  }

  return unique(found.map((n) => canonicalNumber(n)));
}

export function extractAmountsEn(text: string): string[] {
  const found: number[] = [];
  let match: RegExpExecArray | null;
  const re =
    /(?:(RMB|CNY|USD|US\$|EUR|HKD|¥|\$)\s*)([\d,]+(?:\.\d+)?)(?:\s*(?:million|billion|thousand))?|([\d,]+(?:\.\d+)?)\s*(?:(RMB|CNY|USD|EUR|HKD))(?:\s*(million|billion|thousand))?/gi;
  while ((match = re.exec(text))) {
    if (!match[1] && !match[4]) continue;
    const num = Number((match[2] ?? match[3]).replace(/,/g, ''));
    if (Number.isNaN(num)) continue;
    const scale = /million/i.test(match[0])
      ? 1e6
      : /billion/i.test(match[0])
        ? 1e9
        : /thousand/i.test(match[0])
          ? 1e3
          : 1;
    found.push(Math.round(num * scale * 100) / 100);
  }
  return unique(found.map((n) => canonicalNumber(n)));
}

function canonicalNumber(n: number): string {
  // Avoid floating point artifacts; amounts are normalized to plain integer
  // strings when they are whole values.
  if (Number.isInteger(n)) return n.toFixed(0);
  return n.toFixed(2).replace(/0$/, '');
}

// ---------------------------------------------------------------------------
// Dates (normalized to ISO yyyy-mm-dd)
// ---------------------------------------------------------------------------

const MONTHS: Record<string, number> = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
  july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9,
  sept: 9, oct: 10, nov: 11, dec: 12,
};

function iso(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 100) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function extractDatesEn(text: string): string[] {
  const found: string[] = [];
  let match: RegExpExecArray | null;

  const isoRe = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g;
  while ((match = isoRe.exec(text))) {
    const d = iso(Number(match[1]), Number(match[2]), Number(match[3]));
    if (d) found.push(d);
  }

  const namedRe =
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:day\s+of\s+)?(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?,?\s+(\d{4})\b/gi;
  while ((match = namedRe.exec(text))) {
    const d = iso(Number(match[3]), MONTHS[match[2].toLowerCase()], Number(match[1]));
    if (d) found.push(d);
  }

  const namedRe2 =
    /\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/g;
  while ((match = namedRe2.exec(text))) {
    const d = iso(Number(match[3]), MONTHS[match[1].toLowerCase()], Number(match[2]));
    if (d) found.push(d);
  }

  const slashRe = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g;
  while ((match = slashRe.exec(text))) {
    const a = Number(match[1]);
    const b = Number(match[2]);
    // English contracts default to month-first; day-first when month > 12.
    const month = a > 12 ? b : a;
    const day = a > 12 ? a : b;
    const d = iso(Number(match[3]), month, day);
    if (d) found.push(d);
  }

  return unique(found);
}

export function extractDatesZh(text: string): string[] {
  const found: string[] = [];
  let match: RegExpExecArray | null;

  const isoRe = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g;
  while ((match = isoRe.exec(text))) {
    const d = iso(Number(match[1]), Number(match[2]), Number(match[3]));
    if (d) found.push(d);
  }

  const re = /(\d{4}|[二〇○零一二三四五六七八九]{2,4})年\s*(\d{1,2}|[一二三四五六七八九十]{1,3})月\s*(\d{1,2}|[一二三四五六七八九十]{1,3})日/g;
  while ((match = re.exec(text))) {
    const year = /^\d+$/.test(match[1])
      ? Number(match[1])
      : chineseYear(match[1]);
    const month = /^\d+$/.test(match[2]) ? Number(match[2]) : chineseNumber(match[2]);
    const day = /^\d+$/.test(match[3]) ? Number(match[3]) : chineseNumber(match[3]);
    if (year === null || month === null || day === null) continue;
    const d = iso(year, month, day);
    if (d) found.push(d);
  }
  return unique(found);
}

export function extractNumberingEn(text: string): string[] {
  const found: string[] = [];
  let match: RegExpExecArray | null;
  const re = /\b(article|section|clause|annex|schedule)\s+(\d+[A-Za-z]?)(?![A-Za-z0-9])/gi;
  while ((match = re.exec(text))) found.push(match[2].toUpperCase());
  const ordinal = /\b(article|section|clause)\s+\(([a-z])\)(?![A-Za-z0-9])/gi;
  while ((match = ordinal.exec(text))) found.push(match[2].toUpperCase());
  const wordRe = /\b(article|section|clause)\s+(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|seventeenth|eighteenth|nineteenth|twentieth)(?![A-Za-z])/gi;
  while ((match = wordRe.exec(text))) {
    const num = ORDINAL_WORDS[match[2].toLowerCase()];
    if (num) found.push(`${num}`);
  }
  return unique(found);
}
