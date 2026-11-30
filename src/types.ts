export type LocatorType = "page" | "section";
export type CitationStatus = "verified" | "review";

export interface SourceLocator {
  type: LocatorType;
  page?: number;
  sectionId?: string;
  sectionLabel?: string;
}

export interface AttachmentPage {
  number: number;
  heading?: string;
  paragraphs: string[];
}

export interface SectionTag {
  id: string;
  label: string;
  pageNumber: number;
}

export interface AttachmentVersion {
  id: string;
  label: string;
  fileName: string;
  sizeLabel: string;
  importedAt: string;
  pageCount: number;
  pages: AttachmentPage[];
  sections: SectionTag[];
}

export interface SourceRecord {
  id: string;
  title: string;
  authors: string;
  year: string;
  kind: string;
  collection: string;
  accent: string;
  activeVersionId: string;
  versions: AttachmentVersion[];
  note: string;
  tags: string[];
}

export interface CitationHistoryEntry {
  at: string;
  text: string;
}

export interface CitationRecord {
  id: string;
  referenceNumber: number;
  sourceId: string;
  versionId: string;
  locator: SourceLocator;
  quote: string;
  status: CitationStatus;
  reviewReason?: string;
  linkedAt: string;
  reviewedAt?: string;
  history: CitationHistoryEntry[];
}

export type BodyRun =
  | { type: "text"; text: string }
  | { type: "citation"; citationId: string };

export interface BodyParagraph {
  id: string;
  runs: BodyRun[];
}

export interface Manuscript {
  title: string;
  subtitle: string;
  author: string;
  updatedAt: string;
  wordCount: string;
  paragraphs: BodyParagraph[];
}

export interface AppState {
  manuscript: Manuscript;
  sources: SourceRecord[];
  citations: CitationRecord[];
  selectedSourceId: string;
  selectedCitationId: string;
  panelTab: "source" | "references";
}

export interface ToastMessage {
  id: number;
  tone: "success" | "warning" | "info";
  title: string;
  detail?: string;
}
