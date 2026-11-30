export type VersionStatus = "unreleased" | "stable" | "maintenance" | "draft";

export interface VersionRule {
  id: string;
  label: string;
  date: string;
  status: VersionStatus;
}

export interface ChangeEntry {
  id: string;
  snippetId: string;
  sourceVersion: string;
  versionId: string | null;
  type: string;
  title: string;
  detail: string;
  reference: string;
  dependsOn: string[];
  excluded: boolean;
  exclusionReason: string;
  line: number;
}

export interface ParseNote {
  id: string;
  severity: "warning" | "blocker";
  code: "duplicate-heading" | "unknown-version" | "missing-reference";
  message: string;
  line: number;
  entryIds: string[];
}

export interface SourceSnippet {
  id: string;
  team: string;
  fileName: string;
  accent: string;
  markdown: string;
  originalMarkdown: string;
  importedAt: string;
  entries: ChangeEntry[];
  notes: ParseNote[];
}

export type IssueCode =
  | "CROSS_VERSION_REFERENCE"
  | "DUPLICATE_REFERENCE"
  | "DEPENDENCY_MOVED"
  | "DEPENDENCY_MISSING"
  | "DEPENDENCY_CYCLE"
  | "DUPLICATE_TITLE"
  | "DUPLICATE_HEADING"
  | "VERSION_ORDER"
  | "VERSION_DUPLICATE"
  | "VERSION_INVALID"
  | "MISSING_REFERENCE"
  | "UNASSIGNED_ENTRY";

export interface ValidationIssue {
  id: string;
  severity: "blocker" | "warning";
  code: IssueCode;
  title: string;
  message: string;
  entryIds: string[];
  versionIds: string[];
  snippetIds: string[];
  suggestion: string;
}

export interface TransactionLog {
  id: string;
  time: string;
  label: string;
  kind: "import" | "move" | "rule" | "apply" | "undo" | "publish" | "system";
}

export interface WorkspaceCore {
  versions: VersionRule[];
  snippets: SourceSnippet[];
  log: TransactionLog[];
}

export type ViewTab = "board" | "sources" | "preview";

export interface AppState extends WorkspaceCore {
  tab: ViewTab;
  selectedEntryId: string | null;
  selectedSnippetId: string | null;
  teamFilter: string | null;
  search: string;
  dirtyChanges: number;
  appliedAt: string | null;
  published: boolean;
  publishedAt: string | null;
  publishAttempted: boolean;
  issueFilter: "all" | "blocker" | "warning";
}

export interface ImportedFragment {
  fileName: string;
  team: string;
  markdown: string;
  accent?: string;
}

export interface ParsedSnippet {
  entries: ChangeEntry[];
  notes: ParseNote[];
  versionLabels: string[];
  versionDates: Record<string, string>;
}
