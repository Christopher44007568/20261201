/** 核心领域模型：转录稿、对齐结果、合并决定。 */

export interface Sentence {
  /** 在所属转录稿内唯一，如 "p2-s3"。 */
  id: string;
  /** 原始文本；不可识别内容使用 [无法辨认] 占位。 */
  text: string;
  /** 该句（或句内主体）为不可识别标记。 */
  unintelligible: boolean;
}

export interface Paragraph {
  id: string;
  speaker: string;
  /** 档案原件页码（1 起）。 */
  page: number;
  sentences: Sentence[];
}

export interface Transcript {
  id: 'A' | 'B';
  label: string;
  paragraphs: Paragraph[];
}

/** 拍平后的句级对齐单元，携带段落/说话人/页码上下文。 */
export interface Unit {
  key: string;
  paraId: string;
  speaker: string;
  page: number;
  text: string;
  /** 归一化文本，用于等价比较。 */
  norm: string;
  unintelligible: boolean;
  paraStart: boolean;
  paraEnd: boolean;
  /** 在拍平序列中的下标。 */
  index: number;
}

export type AlignKind =
  | 'identical' // 完全一致
  | 'format' // 仅格式差异（空白/标点/大小写/全半角）
  | 'content' // 内容差异
  | 'insert' // 仅 B 有（新增）
  | 'delete' // 仅 A 有（删除）
  | 'move'; // A、B 均有但位置变化

export type AttrFlag =
  | 'speaker-diff' // 说话人不一致
  | 'page-diff' // 页码不一致
  | 'unintelligible-diff' // 不可识别标记不一致
  | 'segmentation-diff'; // 分段边界不一致

export interface AlignRow {
  id: string;
  kind: AlignKind;
  /** A 侧单元（insert 时为空）。 */
  a: Unit[];
  /** B 侧单元（delete 时为空）。 */
  b: Unit[];
  attrs: AttrFlag[];
  /** move 行：在 A 序列中的起始下标。 */
  aIndex?: number;
  /** move 行：在 B 序列中的起始下标。 */
  bIndex?: number;
}

export type Choice = 'A' | 'B' | 'none';

export interface Decision {
  rowId: string;
  /**
   * match 类行：选 A 或 B 文本；
   * insert 行：B=保留新增，none=放弃；
   * delete 行：A=保留原文，none=确认删除；
   * move 行：A=放回 A 的位置，B=采用 B 的位置。
   */
  choice: Choice;
  rationale: string;
  decidedAt: number;
}

/** 下游引用：以“页码 + 页内第几句”定位基线版本 A 中的句子。 */
export interface Citation {
  id: string;
  page: number;
  ordinal: number;
  note: string;
}
