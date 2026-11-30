export type BlockKind = 'paragraph' | 'steps' | 'callout' | 'condition';
export type ViewMode = 'preview' | 'compare';

export interface ManualModel {
  id: string;
  name: string;
  shortName: string;
  code: string;
  color: string;
  tint: string;
  description: string;
  revision: string;
}

export interface BaseBlock {
  id: string;
  type: Exclude<BlockKind, 'condition'>;
  body: string;
  items?: string[];
  tone?: 'note' | 'tip' | 'warning';
  title?: string;
}

export interface ConditionalBlock {
  id: string;
  type: 'condition';
  title: string;
  body: string;
  models: string[];
}

export type ContentBlock = BaseBlock | ConditionalBlock;

export interface Chapter {
  id: string;
  title: string;
  summary: string;
  blocks: ContentBlock[];
}

export interface ManualMeta {
  title: string;
  family: string;
  version: string;
  revision: string;
  owner: string;
  updatedAt: string;
}

export interface ManualState {
  meta: ManualMeta;
  models: ManualModel[];
  chapters: Chapter[];
}

export interface ExpandedChapter {
  chapter: Chapter;
  number: string;
  blocks: ContentBlock[];
  hasConditions: boolean;
  unreachableCount: number;
}

export interface DiffLine {
  id: string;
  kind: 'same' | 'added' | 'removed' | 'changed';
  label: string;
  text: string;
}
