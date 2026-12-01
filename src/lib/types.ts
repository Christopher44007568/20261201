/**
 * 文本锚点：用字符偏移在文档全文中定位一个选区。
 * 偏移基于文档 paragraphs 拼接后的纯文本（以 \n 连接）。
 */
export interface TextAnchor {
  /** 选区起点（含），基于文档全文的字符偏移 */
  start: number;
  /** 选区终点（不含） */
  end: number;
  /** 锚点所在段落 id */
  paragraphId: string;
  /** 锚点在所属段落内的起点偏移 */
  startInParagraph: number;
  /** 锚点在所属段落内的终点偏移 */
  endInParagraph: number;
}

export interface Annotation {
  id: string;
  /** 批注正文 */
  body: string;
  author: string;
  createdAt: string;
  /** 批注绑定的锚点；失效批注可能为 null */
  anchor: TextAnchor | null;
  /** 锚点引用的原文（用于迁移匹配） */
  quote: string;
  /** 锚点前后的上下文片段（用于消除重复文本歧义） */
  contextBefore: string;
  contextAfter: string;
  resolved: boolean;
}

export interface Paragraph {
  id: string;
  text: string;
}

export interface DocDocument {
  id: string;
  title: string;
  paragraphs: Paragraph[];
}

export type MatchType = 'exact' | 'normalized' | 'fuzzy' | 'none';

export type MigrationStatus =
  | 'pending'
  | 'matched'
  | 'migrated'
  | 'orphan'
  | 'reverted';

/** 匹配引擎为一条旧批注给出的目标建议（尚未生效） */
export interface MatchSuggestion {
  annotationId: string;
  matchType: MatchType;
  /** 0-1 的综合置信度 */
  confidence: number;
  /** 建议锚点；无候选时为 null */
  anchor: TextAnchor | null;
  /** 目标段落 id；无候选时为 null */
  paragraphId: string | null;
  /** 候选打分明细，便于界面解释“为什么是这里” */
  reasons: string[];
}

/** 迁移台中的一条工作项，记录批注的迁移状态 */
export interface MigrationItem {
  annotation: Annotation;
  status: MigrationStatus;
  suggestion: MatchSuggestion | null;
  /** 生效后的新锚点（迁移后才有值） */
  migratedAnchor: TextAnchor | null;
  /** 迁移前的原始锚点快照，供撤销使用 */
  originalAnchor: TextAnchor | null;
  /** 迁移前的 resolved 状态快照 */
  originalResolved: boolean;
}

/** 一次迁移操作的快照，撤销时整体回滚 */
export interface MigrationSnapshot {
  id: string;
  createdAt: string;
  /** 本次迁移涉及的批注 id 及其迁移前完整状态 */
  items: Array<{
    annotationId: string;
    anchor: TextAnchor | null;
    resolved: boolean;
    status: MigrationStatus;
  }>;
  label: string;
}
