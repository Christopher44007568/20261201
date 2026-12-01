export type RuleMode = "literal" | "regex";

export interface ReplacementRule {
  mode: RuleMode;
  find: string;
  replace: string;
  caseSensitive: boolean;
  multiline: boolean;
  dotAll: boolean;
  contextEnabled: boolean;
  contextBefore: string;
  contextAfter: string;
}

export interface AppliedRule {
  fingerprint: string;
  afterContent: string;
  label: string;
  appliedAt: number;
}

export interface TextFile {
  id: string;
  name: string;
  path: string;
  content: string;
  size: number;
  source: "sample" | "upload";
  appliedRules: AppliedRule[];
}

export interface MatchPreview {
  index: number;
  start: number;
  end: number;
  line: number;
  column: number;
  oldPrefix: string;
  oldMatch: string;
  oldSuffix: string;
  newPrefix: string;
  replacement: string;
  newSuffix: string;
  leadingEllipsis: boolean;
  trailingEllipsis: boolean;
}

export interface FilePreview {
  file: TextFile;
  matches: MatchPreview[];
  contentAfter: string;
  applied: boolean;
  fingerprint: string;
  error?: string;
}

export interface ZipEntry {
  path: string;
  content: string;
}
