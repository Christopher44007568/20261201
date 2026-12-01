export type BlockType = 'heading' | 'paragraph' | 'list' | 'table' | 'note';

export interface Footnote {
  id: string;
  text: string;
}

export interface DocLink {
  id: string;
  label: string;
  url: string;
}

export interface Block {
  id: string;
  type: BlockType;
  text: string;
  footnoteIds?: string[];
  linkIds?: string[];
  lines: number;
}

export interface Section {
  id: string;
  title: string;
  level: 1 | 2;
  blocks: Block[];
}

export interface DocVersion {
  version: string;
  title: string;
  sections: Section[];
  footnotes: Footnote[];
  links: DocLink[];
}

/** 分页后的块：附带页码 */
export interface PlacedBlock extends Block {
  page: number;
  sectionId: string;
  sectionTitle: string;
}

export interface Page {
  pageNumber: number;
  blocks: PlacedBlock[];
  footnotes: Footnote[];
}

export type RiskLevel = 'high' | 'low';

export type ChangeKind = 'added' | 'removed' | 'modified';

export interface ChangeItem {
  id: string;
  kind: ChangeKind;
  risk: RiskLevel;
  /** 变更定位锚点：预览中对应块的 id */
  anchorBlockId: string;
  sectionTitle: string;
  summary: string;
  detail: string;
}
