export type NoteKind = "footnote" | "endnote";

export interface TextSegment {
  type: "text";
  value: string;
}

export interface CitationSegment {
  type: "cite";
  noteId: string;
  fallbackNumber?: string;
  removed?: boolean;
  removedAt?: number;
}

export type Segment = TextSegment | CitationSegment;

export interface Paragraph {
  id: string;
  segments: Segment[];
}

export interface Note {
  id: string;
  kind: NoteKind;
  chapterId: string;
  number: string;
  text: string;
  sourceLabel?: string;
}

export interface Chapter {
  id: string;
  indexLabel: string;
  title: string;
  kicker: string;
  paragraphs: Paragraph[];
  footnoteIds: string[];
}

export interface RemovedCitation {
  noteId: string;
  chapterId: string;
  paragraphId: string;
  segmentIndex: number;
  fallbackNumber?: string;
  removedAt: number;
}

export interface Book {
  id: string;
  title: string;
  subtitle: string;
  author: string;
  chapters: Chapter[];
  notes: Note[];
  endnoteIds: string[];
  removedCitations: RemovedCitation[];
}

export type IssueKind =
  | "orphan-reference"
  | "dangling-note"
  | "duplicate-number"
  | "missing-text";

export interface ProofIssue {
  id: string;
  kind: IssueKind;
  severity: "error" | "warning";
  title: string;
  detail: string;
  chapterId: string;
  noteId?: string;
  paragraphId?: string;
  segmentIndex?: number;
}

export interface CitationLocation {
  noteId: string;
  chapterId: string;
  paragraphId: string;
  segmentIndex: number;
  fallbackNumber?: string;
}

export type AuditTab = "issues" | "footnotes" | "endnotes";

export interface DeskState {
  book: Book;
  selectedChapterId: string;
  selectedNoteId: string | null;
  auditTab: AuditTab;
  issueFilter: IssueKind | "all";
  lastAction: string | null;
  savedAt: number;
}

export interface ScanResult {
  issues: ProofIssue[];
  citations: CitationLocation[];
  usage: Map<string, CitationLocation[]>;
}
