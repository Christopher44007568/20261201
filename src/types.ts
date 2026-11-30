export type TargetKind = "section" | "table" | "figure" | "footnote";

export interface TextPart {
  type: "text";
  text: string;
}

export interface RefPart {
  type: "ref";
  refId: string;
}

export type RichPart = TextPart | RefPart;

export interface Paragraph {
  id: string;
  parts: RichPart[];
}

export interface DocumentSection {
  id: string;
  title: string;
  paragraphs: Paragraph[];
}

export interface Reference {
  id: string;
  sourceSectionId: string;
  paragraphId: string;
  targetId: string;
  display: string;
  anchor: string;
}

export interface Target {
  id: string;
  kind: TargetKind;
  title: string;
  sectionId?: string;
  data?: {
    headers?: string[];
    rows?: string[][];
    caption?: string;
    note?: string;
  };
}

export interface StandardDocument {
  title: string;
  code: string;
  version: string;
  abstract: string;
  status: "draft" | "published";
  sections: DocumentSection[];
  targets: Target[];
  references: Reference[];
  lastSavedAt: string;
}

export interface NumberedTarget extends Target {
  number: number;
  label: string;
  shortLabel: string;
  anchor: string;
}

export interface RefLocation {
  sectionId: string;
  sectionTitle: string;
  paragraphId: string;
  paragraphIndex: number;
  refIndex: number;
}

export interface ReferenceView extends Reference {
  target?: NumberedTarget;
  location: RefLocation;
  status: "ok" | "missing" | "stale";
}

export interface Issue {
  id: string;
  severity: "error" | "warning";
  code: "missing-target" | "reference-cycle" | "stale-reference";
  title: string;
  detail: string;
  sources: Array<{
    refId?: string;
    targetId?: string;
    location: RefLocation;
  }>;
}

export interface ValidationReport {
  checkedAt: string;
  issues: Issue[];
  referenceCount: number;
  targetCount: number;
  syncedCount: number;
  canPublish: boolean;
}

export interface RenumberChange {
  targetId: string;
  kind: TargetKind;
  title: string;
  oldLabel: string;
  newLabel: string;
  oldAnchor: string;
  newAnchor: string;
  oldNumber: number;
  newNumber: number;
}

export interface ReferenceChange {
  refId: string;
  targetId: string;
  title: string;
  location: RefLocation;
  oldDisplay: string;
  newDisplay: string;
  oldAnchor: string;
  newAnchor: string;
  selected: boolean;
  targetChanged: boolean;
}

export interface RenumberPreview {
  oldOrder: string[];
  newOrder: string[];
  changes: RenumberChange[];
  referenceChanges: ReferenceChange[];
}
