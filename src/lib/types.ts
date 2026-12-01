/** 合同文本的三个来源区域 */
export type Section = 'body' | 'table' | 'attachment';
 
export const SECTION_LABELS: Record<Section, string> = {
  body: '正文',
  table: '表格',
  attachment: '附件',
};
 
/** 金额写法类别 */
export type AmountKind = 'arabic' | 'chinese-upper' | 'chinese-lower';
 
export const KIND_LABELS: Record<AmountKind, string> = {
  arabic: '阿拉伯数字',
  'chinese-upper': '中文大写',
  'chinese-lower': '中文小写',
};
 
/** 金额语义角色（用于依赖校验） */
export type AmountRole = 'principal' | 'tax' | 'gross' | 'other';
 
export const ROLE_LABELS: Record<AmountRole, string> = {
  principal: '主金额（不含税）',
  tax: '税额',
  gross: '价税合计',
  other: '其他金额',
};
 
export interface AmountMention {
  id: string;
  /** 原文片段 */
  raw: string;
  /** 规范化十进制字符串（等值不同写法归一） */
  decimal: string;
  /** 数值（由 decimal 转换，仅供显示/排序） */
  value: number;
  currency: string;
  kind: AmountKind;
  section: Section;
  role: AmountRole;
  /** 原文前后文，便于定位 */
  context: string;
}
 
export interface TaxRateMention {
  id: string;
  raw: string;
  /** 小数形式，如 0.13 */
  rate: number;
  section: Section;
  context: string;
}
 
export type IssueSeverity = 'error' | 'warning' | 'info';
 
export interface Issue {
  severity: IssueSeverity;
  code:
    | 'ROLE_VALUE_MISMATCH'
    | 'FORMAT_ONLY_DIFF'
    | 'CURRENCY_MISMATCH'
    | 'TAX_RATE_MISMATCH'
    | 'DEPENDENCY_STALE'
    | 'DEPENDENCY_OK'
    | 'UPPERCASE_MISMATCH';
  message: string;
  mentionIds: string[];
}
 
export interface CheckReport {
  amounts: AmountMention[];
  taxRates: TaxRateMention[];
  issues: Issue[];
  /** 主金额当前值（规范化十进制），未识别到时为 null */
  principal: { decimal: string; currency: string } | null;
}
