export type CheckId =
  | 'missing-pages'
  | 'naming-conflict'
  | 'empty-directory'
  | 'duplicate-content'
  | 'rule-error';

export type CheckState = 'passed' | 'failed' | 'skipped' | 'error';
export type Severity = 'error' | 'warning' | 'info';
export type FileKind = 'image' | 'document' | 'text' | 'archive' | 'audio' | 'video' | 'other';

export interface ArchiveFile {
  id: string;
  path: string;
  name: string;
  directory: string;
  extension: string;
  mimeType: string;
  kind: FileKind;
  size: number;
  lastModified: number;
  sha256: string;
  hashError?: string;
}

export interface ArchiveDirectory {
  path: string;
  name: string;
  depth: number;
  fileCount: number;
  totalBytes: number;
  isEmpty: boolean;
}

export interface TreeNode {
  path: string;
  name: string;
  kind: 'file' | 'directory';
  size: number;
  fileCount: number;
  children: TreeNode[];
}

export interface Finding {
  id: string;
  check: CheckId;
  severity: Severity;
  title: string;
  message: string;
  paths: string[];
  details?: Record<string, string | number | boolean | string[] | number[]>;
}

export interface CheckStatus {
  id: CheckId;
  label: string;
  state: CheckState;
  findingCount: number;
  message: string;
}

export interface ScanProgress {
  phase: 'walking' | 'hashing' | 'validating' | 'done';
  discovered: number;
  hashed: number;
  totalBytes: number;
  currentPath: string;
}

export interface ScanSnapshot {
  archiveName: string;
  files: ArchiveFile[];
  directories: ArchiveDirectory[];
  startedAt: string;
  completedAt: string;
  durationMs: number;
}

export interface CatalogReport extends ScanSnapshot {
  schema: 'archive-catalog-report/v1';
  generatedAt: string;
  summary: {
    fileCount: number;
    directoryCount: number;
    emptyDirectoryCount: number;
    totalBytes: number;
    totalFindings: number;
    duplicateGroups: number;
    duplicateWastedBytes: number;
  };
  capabilities: {
    emptyDirectoryDetection: boolean;
  };
  findings: Finding[];
  checks: CheckStatus[];
  rules: CatalogRules;
  tree: TreeNode;
  limitations: string[];
}

export interface MissingPagesRule {
  id: string;
  directory: string;
  pattern: string;
  start: number;
  end: number;
  extensions?: string[];
}

export interface NamingConflictConfig {
  enabled: boolean;
  scope?: string;
  caseInsensitive?: boolean;
  unicodeNormalize?: boolean;
  sameStem?: boolean;
  invalidCharacters?: string;
  ignoreExtensions?: string[];
}

export interface CatalogRules {
  version: 1;
  name?: string;
  ignore?: string[];
  checks: {
    missingPages?: {
      enabled: boolean;
      rules: MissingPagesRule[];
    };
    namingConflicts?: NamingConflictConfig;
    emptyDirectories?: {
      enabled: boolean;
      ignore?: string[];
    };
    duplicates?: {
      enabled: boolean;
      minSize?: number;
      extensions?: string[];
    };
  };
}

export const DEFAULT_RULES: CatalogRules = {
  version: 1,
  name: '示例卷宗规则',
  ignore: ['**/.DS_Store', '**/Thumbs.db', '**/desktop.ini'],
  checks: {
    missingPages: {
      enabled: true,
      rules: [
        {
          id: '卷宗 001 页码连续性',
          directory: '卷宗-001',
          pattern: '^页-(\\d{3})\\.(tif|tiff|jpg|jpeg|png)$',
          start: 1,
          end: 12,
          extensions: ['tif', 'tiff', 'jpg', 'jpeg', 'png'],
        },
      ],
    },
    namingConflicts: {
      enabled: true,
      scope: '.',
      caseInsensitive: true,
      unicodeNormalize: true,
      sameStem: false,
    },
    emptyDirectories: { enabled: true },
    duplicates: { enabled: true, minSize: 1 },
  },
};
