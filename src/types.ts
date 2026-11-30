export type AnchorStatus = "active" | "relocated" | "invalid";

export interface Reviewer {
  id: string;
  name: string;
  initials: string;
  role: string;
  color: string;
  tint: string;
}

export interface DocumentSection {
  id: string;
  number: string;
  title: string;
}

export interface DocumentParagraph {
  id: string;
  sectionId: string;
  order: number;
  text: string;
  kind: "body" | "lead";
}

export interface ReviewDocument {
  title: string;
  subtitle: string;
  author: string;
  version: string;
  updatedAt: string;
  sections: DocumentSection[];
  paragraphs: DocumentParagraph[];
}

export interface AnnotationAnchor {
  paragraphId: string;
  quote: string;
  start: number;
  end: number;
  resolvedText: string;
  sectionIdAtCreation: string;
  orderAtCreation: number;
  lastResolvedAt: string;
}

export interface ReviewAnnotation {
  id: string;
  reviewerId: string;
  paragraphId: string;
  quote: string;
  comment: string;
  tags: string[];
  createdAt: string;
  anchor: AnnotationAnchor;
  anchorStatus: AnchorStatus;
  anchorNote: string;
}

export interface GroupMember {
  annotationId: string;
  sourceGroupId: string;
  sourceGroupTitle: string;
  reviewerId: string;
  reviewerName: string;
  reviewerInitials: string;
  reviewerColor: string;
  quote: string;
  comment: string;
  tags: string[];
  anchorStatus: AnchorStatus;
  anchorNote: string;
  addedAt: string;
}

export interface GroupMergeInfo {
  sourceGroupIds: string[];
  sourceGroupTitles: string[];
  mergedAt: string;
  mergedBy: string;
}

export interface OpinionGroup {
  id: string;
  title: string;
  summary: string;
  tags: string[];
  order: number;
  members: GroupMember[];
  createdAt: string;
  updatedAt: string;
  mergeInfo?: GroupMergeInfo;
}

export interface ArchivedGroup {
  id: string;
  action: "merge" | "split";
  at: string;
  resultingGroupIds: string[];
  snapshot: OpinionGroup;
}

export type DecisionType =
  | "merge"
  | "split"
  | "reorder"
  | "relocate"
  | "invalidate"
  | "import";

export interface DecisionRecord {
  id: string;
  type: DecisionType;
  title: string;
  at: string;
  groupIds: string[];
  memberIds: string[];
  detail: string;
}

export interface WorkspaceState {
  schemaVersion: 1;
  document: ReviewDocument;
  reviewers: Reviewer[];
  annotations: ReviewAnnotation[];
  groups: OpinionGroup[];
  archive: ArchivedGroup[];
  decisions: DecisionRecord[];
  nextGroupNumber: number;
  updatedAt: string;
}

export interface UndoEntry {
  id: string;
  label: string;
  at: string;
  snapshot: WorkspaceState;
}

export interface ImportedAnnotation {
  reviewer: string;
  paragraph: number | string;
  quote: string;
  comment: string;
  tags: string[];
}

export interface ImportPayload {
  reviewers?: Array<Partial<Reviewer> & { name: string }>;
  annotations: ImportedAnnotation[];
}

export interface MergeInput {
  groupIds: string[];
  title: string;
  summary: string;
  tags: string[];
}

export interface SplitInput {
  groupId: string;
  memberIds: string[];
  title: string;
  summary: string;
}

export interface ExportGroupSummary {
  id: string;
  order: number;
  title: string;
  summary: string;
  tags: string[];
  memberCount: number;
  sourceGroupTitles: string[];
  memberStates: Record<AnchorStatus, number>;
}

export interface ExportReport {
  exportedAt: string;
  document: {
    title: string;
    version: string;
    updatedAt: string;
    paragraphCount: number;
  };
  totals: {
    sourceAnnotations: number;
    activeGroups: number;
    unmergedGroups: number;
    mergedGroups: number;
    invalidAnchors: number;
    relocatedAnchors: number;
  };
  unmergedGroups: ExportGroupSummary[];
  groups: Array<
    ExportGroupSummary & {
      members: GroupMember[];
    }
  >;
  anchorExceptions: Array<{
    annotationId: string;
    reviewerName: string;
    quote: string;
    status: AnchorStatus;
    note: string;
  }>;
  decisions: DecisionRecord[];
  validation: {
    unmergedCountMatches: boolean;
    memberConservation: boolean;
    activeMemberCount: number;
    annotatedSourceCount: number;
  };
}
