export type CommentStatus = 'open' | 'in-progress' | 'resolved' | 'rejected';

/**
 * 锚点定位结果。除 exact 之外的任何状态都必须显式暴露给用户，
 * 不允许把批注静默挂到错误段落上。
 */
export type AnchorState =
  | 'exact'
  | 'paragraph-shifted'
  | 'in-paragraph-shifted'
  | 'relocated'
  | 'ambiguous'
  | 'orphan';

export interface TextRange {
  start: number;
  end: number;
}

export interface Paragraph {
  index: number;
  start: number;
  end: number;
  text: string;
  hash: string;
}

export interface ParsedDoc {
  text: string;
  paragraphs: Paragraph[];
}

export interface Anchor {
  id: string;
  /** 创建批注时选中的原文，用于后续全局比对 */
  quote: string;
  /** 选区前 32 个字符的上下文 */
  prefix: string;
  /** 选区后 32 个字符的上下文 */
  suffix: string;
  /** 选区起始段落的内容哈希 */
  paragraphHash: string;
  paragraphIndex: number;
  /** 创建时的全文绝对偏移 */
  startOffset: number;
  endOffset: number;
  /** 创建时的段内偏移 */
  startInParagraph: number;
  endInParagraph: number;
  createdAt: number;
}

export interface ResolvedRange extends TextRange {
  paragraphIndex: number;
}

export interface AnchorResolution {
  state: AnchorState;
  /** 唯一定位成功时的结果；ambiguous / orphan 时为 null */
  range: ResolvedRange | null;
  /** ambiguous 时给出全部候选，由用户裁决，不自动猜测 */
  candidates: ResolvedRange[];
  reason: string;
}

export interface AnchorEvent {
  at: number;
  versionId: string;
  state: AnchorState;
  detail: string;
  range: ResolvedRange | null;
}

export interface Comment {
  id: string;
  anchor: Anchor;
  author: string;
  body: string;
  createdAt: number;
  updatedAt: number;
  status: CommentStatus;
  /** 仅追加的漂移/重定位审计记录 */
  events: AnchorEvent[];
}

export interface DocVersion {
  id: string;
  label: string;
  reason: 'seed' | 'snapshot' | 'restore';
  createdAt: number;
  text: string;
  contentHash: string;
  /** restore 版本记录来源版本，保证恢复链路可重复 */
  restoredFromId: string | null;
  /** 已提交快照的内容哈希；与 contentHash 不同表示存在未落盘的编辑 */
  committedHash: string;
}

export interface PersistedState {
  schemaVersion: 1;
  versions: DocVersion[];
  comments: Comment[];
  currentReviewer: string;
}
