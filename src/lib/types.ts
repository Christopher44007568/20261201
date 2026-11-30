export type VersionId = 'v1' | 'v2' | 'v3';

export const VERSION_IDS: VersionId[] = ['v1', 'v2', 'v3'];

export type ChangeKind =
  | 'same'
  | 'modified'
  | 'moved'
  | 'moved-modified'
  | 'added'
  | 'deleted';

/** 一个版本中的单个段落。 */
export interface Paragraph {
  /** 版本内从 0 开始的原始序号。 */
  index: number;
  text: string;
}

/** 两个版本对齐后的一行。 */
export interface AlignRow {
  /** 行内稳定 id。 */
  id: string;
  left: Paragraph | null;
  right: Paragraph | null;
  similarity: number;
  kind: ChangeKind;
  /** 配对成功时为 true，用于判断是否为移动。 */
  matched: boolean;
}

/** 三版本对齐后的一行，每个版本至多一个段落。 */
export interface ThreeWayRow {
  id: string;
  v1: Paragraph | null;
  v2: Paragraph | null;
  v3: Paragraph | null;
  /** v1→v2 的变化。 */
  change12: ChangeKind;
  /** v2→v3 的变化。 */
  change23: ChangeKind;
}

/** 合并编辑区中的一个合并单元（可由多个对齐行组合）。 */
export interface MergeUnit {
  id: string;
  /** 组合进来的对齐行 id，首项为主行。 */
  rowIds: string[];
  /** 用户最终保留的合并文本。 */
  text: string;
  /** 合并注记。 */
  note: string;
}

export interface VersionInput {
  id: VersionId;
  label: string;
  text: string;
}

export interface ProjectState {
  versions: VersionInput[];
  /** 三栏展示顺序，元素为 VersionId 的排列。 */
  order: VersionId[];
  units: MergeUnit[];
}

export interface CharDiffSegment {
  type: 'equal' | 'insert' | 'delete';
  text: string;
}
