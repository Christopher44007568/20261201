/**
 * 审阅工作区领域模型。全部为可序列化的普通数据，便于持久化到 IndexedDB。
 */

/** 三类操作：编辑、评论、修订建议 */
export type IssueType = 'edit' | 'comment' | 'suggestion';

/** 问题处理状态 */
export type IssueStatus = 'open' | 'resolved';

/** 段落内的文本选区（基于段落文本的字符偏移） */
export interface TextSelection {
  start: number;
  end: number;
}

/** 一个审阅问题/操作 */
export interface ReviewIssue {
  id: string;
  type: IssueType;
  paragraphId: string;
  /** 基于原始段落文本的选区，缺省表示针对整段 */
  selection: TextSelection | null;
  title: string;
  body: string;
  /** 修订建议类型专用：建议替换文本；编辑类型可记录预期修改说明 */
  proposedText: string | null;
  status: IssueStatus;
  createdAt: number;
  resolvedAt: number | null;
  /** 处理时对应的已保存段落版本，用于审计 */
  resolvedParagraphVersion: number | null;
}

/** 文档段落 */
export interface Paragraph {
  id: string;
  /** 持久化、已保存的正文 */
  text: string;
  /** 单调递增的版本号，每次保存 +1 */
  version: number;
}

/** 未保存的段落草稿 */
export interface ParagraphDraft {
  paragraphId: string;
  text: string;
  /** 草稿基线版本，用于判断是否仍与已保存版本一致 */
  baseVersion: number;
  updatedAt: number;
}

/** 跳转前保存的视图快照，用于“返回原位” */
export interface ViewSnapshot {
  id: string;
  paragraphId: string | null;
  selection: TextSelection | null;
  scrollTop: number;
  /** 当时打开的问题 */
  activeIssueId: string | null;
  createdAt: number;
}

export interface ScrollAnchor {
  paragraphId: string | null;
  selection: TextSelection | null;
  scrollTop: number;
}

/** 完整工作区状态（IndexedDB 中的单一快照） */
export interface WorkspaceState {
  schemaVersion: number;
  documentTitle: string;
  paragraphs: Paragraph[];
  issues: ReviewIssue[];
  /** 本地处理队列，按顺序存放问题 id */
  queue: string[];
  drafts: Record<string, ParagraphDraft>;
  returnStack: ViewSnapshot[];
  activeIssueId: string | null;
  activeParagraphId: string | null;
  activeSelection: TextSelection | null;
  scrollAnchor: ScrollAnchor;
  processedCount: number;
  updatedAt: number;
}

export const SCHEMA_VERSION = 1;

export function createEmptyState(documentTitle = '未命名稿件'): WorkspaceState {
  return {
    schemaVersion: SCHEMA_VERSION,
    documentTitle,
    paragraphs: [],
    issues: [],
    queue: [],
    drafts: {},
    returnStack: [],
    activeIssueId: null,
    activeParagraphId: null,
    activeSelection: null,
    scrollAnchor: { paragraphId: null, selection: null, scrollTop: 0 },
    processedCount: 0,
    updatedAt: Date.now()
  };
}

export const ISSUE_TYPE_LABELS: Record<IssueType, string> = {
  edit: '编辑',
  comment: '评论',
  suggestion: '修订建议'
};
