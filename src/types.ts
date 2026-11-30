export type ScanPhase = 'stage1' | 'stage2' | 'complete' | 'paused';
export type FileStatus = 'ok' | 'modified' | 'read-error' | 'missing';
export type KeepStrategy = 'oldest' | 'newest' | 'shortest-path' | 'longest-path';

export interface DirectoryRoot {
  key: string;
  name: string;
  label: string;
  handle: FileSystemDirectoryHandle;
}

export interface FileRecord {
  key: string;
  sessionId: string;
  rootKey: string;
  rootName: string;
  relativePath: string;
  displayPath: string;
  name: string;
  size: number;
  lastModified: number;
  chunkDigest: string | null;
  fullDigest: string | null;
  status: FileStatus;
  error: string | null;
  modifiedAtStage: 'stage1' | 'stage2' | null;
  stage1Complete: boolean;
  stage2Complete: boolean;
}

export interface RetentionRules {
  strategy: KeepStrategy;
  protectedExtensions: string;
  protectedPathFragments: string;
  minimumCandidateBytes: number;
}

export interface ScanSession {
  id: string;
  createdAt: number;
  updatedAt: number;
  roots: DirectoryRoot[];
  phase: ScanPhase;
  stage1Complete: boolean;
  stage2Complete: boolean;
  totalFiles: number;
  stage1Processed: number;
  stage2Total: number;
  stage2Processed: number;
  filesChanged: number;
  readErrors: number;
  rules: RetentionRules;
  lastError: string | null;
}

export interface ScanSummary {
  totalFiles: number;
  totalBytes: number;
  exactGroups: number;
  exactFiles: number;
  exactReclaimableBytes: number;
  sameNameGroups: number;
  modifiedFiles: number;
  failedFiles: number;
}

export interface ExactGroup {
  id: string;
  digest: string;
  size: number;
  files: FileRecord[];
}

export interface SameNameGroup {
  id: string;
  name: string;
  files: FileRecord[];
}

export interface CandidateEvidence {
  candidate: FileRecord;
  keeper: FileRecord;
  groupId: string;
  digest: string;
  rule: string;
  protectedReason: string | null;
}

export interface AuditResult {
  summary: ScanSummary;
  exactGroups: ExactGroup[];
  sameNameGroups: SameNameGroup[];
  modifiedFiles: FileRecord[];
  failedFiles: FileRecord[];
  candidates: CandidateEvidence[];
  protectedSkips: CandidateEvidence[];
  generatedAt: number;
  rules: RetentionRules;
}

export type WorkerRequest =
  | {
      id: number;
      kind: 'sample';
      file: File;
      sampleSize: number;
    }
  | {
      id: number;
      kind: 'full';
      file: File;
      bufferSize: number;
    };

export type WorkerResponse =
  | { id: number; ok: true; digest: string; bytesRead: number }
  | { id: number; ok: false; error: string };
