/**
 * 区划名称归一化：去掉常见建制后缀，得到用于匹配的核心地名。
 * 例如 武隆县 / 武隆区 -> 武隆；巢湖市（县级）-> 巢湖。
 */

const SUFFIX_PATTERN =
  /(自治县|自治旗|自治区|自治州|地区|盟|县|区|市|旗|林区|特区)$/;

export function normalizeName(name: string): string {
  let core = name.replace(/\s+/g, '').trim();
  let previous: string;
  do {
    previous = core;
    core = core.replace(SUFFIX_PATTERN, '');
  } while (core !== previous && core.length > 1);
  return core || previous;
}

/** 代码归一化：仅保留数字（业务数据中可能含空格或前导符号） */
export function normalizeCode(code: string): string {
  return (code ?? '').replace(/\D/g, '');
}
