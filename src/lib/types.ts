export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export type ReferenceKind = 'markdown' | 'wiki';

export interface RawReference {
  kind: ReferenceKind;
  raw: string;
  label: string;
  target: string;
  offset: number;
}

export interface HeadingToken {
  level: HeadingLevel;
  title: string;
  plainTitle: string;
  baseSlug: string;
  explicitId?: string;
  legacyId?: string;
  headingLine: number;
  headingEndLine: number;
}

export interface ParsedBlockTemplate {
  hash: string;
  raw: string;
  kind: 'preamble' | 'section';
  heading?: HeadingToken;
  body: string;
  bodyOffset: number;
  references: RawReference[];
  hasTocDirective: boolean;
}

export interface DocumentBlock extends ParsedBlockTemplate {
  index: number;
  startLine: number;
  endLine: number;
}

export interface HeadingRecord {
  id: string;
  level: HeadingLevel;
  title: string;
  plainTitle: string;
  number: string;
  numberParts: number[];
  path: string[];
  empty: boolean;
  line: number;
  startLine: number;
  endLine: number;
  blockIndex: number;
  explicitId?: string;
  legacyId?: string;
  aliases: string[];
  accessibleName: string;
  tocLabel: string;
}

export interface ReferenceRecord {
  id: string;
  blockIndex: number;
  sourceHeadingId?: string;
  kind: ReferenceKind;
  raw: string;
  label: string;
  target: string;
  resolvedId?: string;
  accessibleName: string;
  valid: boolean;
}

export interface TocItem {
  id: string;
  level: HeadingLevel;
  depth: number;
  number: string;
  title: string;
  empty: boolean;
  accessibleName: string;
}

export interface IndexMetrics {
  parsedSections: number;
  reusedSections: number;
  totalSections: number;
  changedSections: number;
  characterCount: number;
  headingCount: number;
  referenceCount: number;
  elapsedMs: number;
}

export interface DocumentIndex {
  text: string;
  blocks: DocumentBlock[];
  headings: HeadingRecord[];
  chapters: Chapter[];
  toc: TocItem[];
  references: ReferenceRecord[];
  byId: Record<string, HeadingRecord>;
  byAlias: Record<string, HeadingRecord>;
  chapterIds: string[];
  minLevel: HeadingLevel;
  metrics: IndexMetrics;
}

export interface IndexInput {
  text: string;
  previous?: DocumentIndex;
}

export interface Chapter {
  id: string;
  heading: HeadingRecord;
  blockStart: number;
  blockEnd: number;
  raw: string;
  title: string;
  number: string;
  empty: boolean;
}

export interface TocChange {
  id: string;
  title: string;
  beforePosition?: number;
  afterPosition?: number;
  beforeNumber: string;
  afterNumber: string;
  beforeAccessibleName: string;
  afterAccessibleName: string;
  changed: boolean;
}

export interface ReferenceChange {
  id: string;
  raw: string;
  beforeSource?: string;
  afterSource?: string;
  beforeTarget: string;
  afterTarget: string;
  beforeAccessibleName: string;
  afterAccessibleName: string;
  valid: boolean;
  changed: boolean;
}

export interface AccessibilityChange {
  key: string;
  kind: '目录项' | '正文引用';
  before: string;
  after: string;
}

export interface ReorderPreview {
  before: DocumentIndex;
  after: DocumentIndex;
  afterText: string;
  orderedChapterIds: string[];
  tocChanges: TocChange[];
  referenceChanges: ReferenceChange[];
  accessibilityChanges: AccessibilityChange[];
  changedCount: number;
}

export interface ScrollSnapshot {
  editorTop: number;
  previewTop: number;
  tocTop: number;
  activeAnchorId?: string;
}

export interface HistorySnapshot {
  text: string;
  index: DocumentIndex;
  scroll: ScrollSnapshot;
  label: string;
}
