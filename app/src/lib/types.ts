export type FieldKey = 'amount' | 'term' | 'termination';

export interface FieldDef {
  key: FieldKey;
  label: string;
  unit: string;
}

export type MatchMode = 'keyword' | 'regex';

export interface ContextCondition {
  /** 前置或后置 */
  position: 'before' | 'after';
  /** 上下文窗口内必须包含的关键词（全部满足） */
  include: string[];
  /** 上下文窗口内出现任一关键词则排除 */
  exclude: string[];
  /** 窗口字符数 */
  windowChars: number;
}

export interface Rule {
  id: string;
  name: string;
  enabled: boolean;
  /** 数字越小优先级越高 */
  priority: number;
  fieldKey: FieldKey;
  matchMode: MatchMode;
  /** keyword 模式下的关键词列表；regex 模式下为正则源串 */
  patterns: string[];
  /** 命中后提取的捕获组；为空表示取整段匹配 */
  captureGroup: number;
  /** 生效章节范围（含端点），null 表示全文 */
  sectionRange: { start: number; end: number } | null;
  context: ContextCondition | null;
  createdAt: number;
  updatedAt: number;
}

export interface Section {
  index: number;
  heading: string;
  content: string;
  /** 章节全文在合同纯文本中的起止偏移 */
  start: number;
  end: number;
}

export interface ContractDoc {
  id: string;
  name: string;
  text: string;
  sections: Section[];
}

export type ReviewStatus = 'pending' | 'confirmed' | 'false_positive';

export interface HitSource {
  ruleId: string;
  ruleName: string;
  priority: number;
  /** 在优先级序列中的名次，1 为最高 */
  rank: number;
}

export interface Hit {
  id: string;
  docId: string;
  fieldKey: FieldKey;
  /** 归一化后的提取值 */
  value: string;
  /** 命中的原文片段 */
  snippet: string;
  sectionIndex: number;
  /** 相对合同纯文本的偏移 */
  start: number;
  end: number;
  /** 命中该位置的全部规则（按优先级排序） */
  sources: HitSource[];
  /** 当前生效规则 id（优先级最高且启用） */
  winnerRuleId: string;
  status: ReviewStatus;
  /** 人工修改后的值；null 表示未修改 */
  editedValue: string | null;
  note: string;
  /** 用于复核状态归并的内容指纹 */
  fingerprint: string;
}

export interface FieldRow {
  fieldKey: FieldKey;
  hitId: string | null;
  value: string;
  status: ReviewStatus;
  sourceRuleId: string | null;
  sectionIndex: number | null;
  manuallySet: boolean;
}
