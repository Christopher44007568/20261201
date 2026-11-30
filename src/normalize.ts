/** 文本归一化：区分“纯格式差异”与“内容差异”。 */

/** 全角转半角。 */
function toHalfWidth(s: string): string {
  return s.replace(/[！-～]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0xfee0),
  );
}

/**
 * 归一化用于等价判断：
 * 去除所有空白与标点、统一全半角、大小写折叠。
 * 归一化后相等而原文不同 → 纯格式差异。
 */
export function normalizeText(raw: string): string {
  return toHalfWidth(raw)
    .toLowerCase()
    .replace(/[\p{P}\p{S}\s]+/gu, '');
}

export const UNINTELLIGIBLE_TOKEN = '[无法辨认]';

/** 判断句子是否为不可识别标记句。 */
export function isUnintelligible(raw: string): boolean {
  const stripped = raw.replace(/\[无法辨认\]/g, '').trim();
  return raw.includes(UNINTELLIGIBLE_TOKEN) && stripped.length === 0;
}
