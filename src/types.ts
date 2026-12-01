export type AnchorStatus = "ok" | "invalid";

export interface DocPage {
  number: number;
  chapter: string;
  paragraphs: string[];
}

export interface DocumentModel {
  id: string;
  title: string;
  subtitle: string;
  author: string;
  edition: string;
  pages: DocPage[];
}

export interface Tag {
  id: string;
  name: string;
  parentId: string | null;
  color: string;
  createdAt: number;
}

export interface Annotation {
  id: string;
  label: string;
  note: string;
  createdAt: number;
}

export interface Excerpt {
  id: string;
  tagIds: string[];
  page: number;
  paragraph: number;
  start: number;
  end: number;
  quote: string;
  contextBefore: string;
  contextAfter: string;
  sourcePage: number;
  annotationId: string | null;
  anchorStatus: AnchorStatus;
  createdAt: number;
  updatedAt: number;
}

export interface Workspace {
  version: 1;
  document: DocumentModel;
  tags: Tag[];
  annotations: Annotation[];
  excerpts: Excerpt[];
}

export interface IntegrityReport {
  cycles: string[][];
  duplicateMembers: Array<{ excerptId: string; tagId: string }>;
  invalidAnchors: string[];
  orphanExcerpts: string[];
}

export interface ExcerptDraft {
  page: number;
  paragraph: number;
  start: number;
  end: number;
  quote: string;
  contextBefore: string;
  contextAfter: string;
  sourcePage: number;
}

export interface DialogTab {
  id: string;
  label: string;
}

export type AppView = "reader" | "inbox" | "sources";
