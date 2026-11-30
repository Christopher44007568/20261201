export type Side = "left" | "right";

export interface PolicySection {
  id: string;
  title: string;
  shortTitle: string;
  start: number;
  end: number;
}

export interface ParagraphPair {
  id: string;
  sectionId: string;
  article: string;
  left: string;
  right: string;
}

export interface PolicyDocument {
  id: string;
  title: string;
  subtitle: string;
  documentNo: string;
  leftLabel: string;
  rightLabel: string;
  leftDate: string;
  rightDate: string;
  sections: PolicySection[];
  paragraphs: ParagraphPair[];
}

export interface WorkspaceUIState {
  syncScroll: boolean;
  foldSame: boolean;
  diffOnly: boolean;
  leftScroll: number;
  rightScroll: number;
  revealedFolds: string[];
}

export interface PersistedWorkspace {
  version: 1;
  closed: boolean;
  savedAt: string;
  document: PolicyDocument;
  ui: WorkspaceUIState;
}
