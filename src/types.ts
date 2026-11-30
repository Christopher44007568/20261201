export type ViewName = "align" | "sources" | "history" | "speakers";

export type RevisionKind =
  | "align"
  | "split"
  | "merge"
  | "rebind"
  | "proofread"
  | "edit"
  | "speaker"
  | "restore";

export interface Speaker {
  id: string;
  name: string;
  role: string;
  color: string;
  initials: string;
  note: string;
}

export interface Sentence {
  id: string;
  text: string;
  sourceText: string;
  sourceSegmentIds: string[];
  proofread: boolean;
}

export interface Paragraph {
  id: string;
  speakerId: string;
  sentences: Sentence[];
  startTime: string;
  sourceParagraphIds: string[];
  confidence: number;
  issue: string | null;
}

export interface AsrSegment {
  id: string;
  time: string;
  speakerName: string;
  text: string;
}

export interface FinalParagraph {
  id: string;
  speakerName: string;
  text: string;
}

export interface SourceBundle {
  asrFile: string;
  finalFile: string;
  speakerFile: string;
  asr: AsrSegment[];
  final: FinalParagraph[];
  importedAt: string;
}

export interface Revision {
  id: string;
  kind: RevisionKind;
  timestamp: string;
  title: string;
  detail: string;
  paragraphIds: string[];
  before: string;
  after: string;
  snapshot: ProjectSnapshot;
}

export interface ProjectSnapshot {
  title: string;
  paragraphs: Paragraph[];
  speakers: Speaker[];
  sources: SourceBundle;
}

export interface Project {
  id: string;
  title: string;
  collection: string;
  narrator: string;
  interviewer: string;
  location: string;
  recordedOn: string;
  speakers: Speaker[];
  paragraphs: Paragraph[];
  revisions: Revision[];
  sources: SourceBundle;
  updatedAt: string;
}

export interface SavedState {
  project: Project;
  view: ViewName;
  savedAt: string;
}

export interface ParagraphFilters {
  query: string;
  speakerId: string;
  status: "all" | "review" | "proofread";
}
