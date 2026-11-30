export type EvidenceKind = 'interview' | 'record' | 'attachment'

export type FactCategory =
  | '时间'
  | '程序'
  | '数据'
  | '人物'
  | '文件'

export type FactStateKey = 'ready' | 'review' | 'missing' | 'invalid'

export type IssueType = 'timeline' | 'duplicate' | 'missing' | 'orphan'

export interface Evidence {
  id: string
  citation: string
  title: string
  kind: EvidenceKind
  source: string
  statedDate: string
  excerpt: string
  fileName: string
  fileSize: number
  importedAt: string
  fingerprint: string
  origin: 'demo' | 'file' | 'manual'
}

export interface Fact {
  id: string
  code: string
  title: string
  statement: string
  eventDate: string
  location: string
  category: FactCategory
  evidenceIds: string[]
  editorNote: string
}

export interface FactState {
  key: FactStateKey
  label: string
  detail: string
  staleEvidenceIds: string[]
  conflictEvidenceIds: string[]
  duplicateEvidenceIds: string[]
}

export interface Issue {
  id: string
  type: IssueType
  label: string
  title: string
  detail: string
  factIds: string[]
  evidenceIds: string[]
}

export interface AuditEvent {
  id: string
  at: string
  action: string
  detail: string
}

export interface FileManifestEntry {
  index: number
  citation: string
  evidenceId: string
  fileName: string
  fileSize: number
  kind: EvidenceKind
  source: string
  statedDate: string
}

export interface CitationEntry {
  citation: string
  evidenceId: string
  title: string
  linkedFacts: Array<{ code: string; title: string; valid: boolean }>
}

export interface PackageIntegrity {
  evidenceCount: number
  fileManifestCount: number
  citationCount: number
  uniqueCitationCount: number
  uiEvidenceCount: number
  consistent: boolean
}

export interface EvidencePackage {
  schemaVersion: '1.0'
  packageId: string
  generatedAt: string
  case: {
    title: string
    caseCode: string
    editor: string
  }
  summary: {
    factCount: number
    evidenceCount: number
    issueCount: number
    invalidFactCount: number
    missingCitationCount: number
  }
  fileManifest: FileManifestEntry[]
  citationIndex: CitationEntry[]
  facts: Array<
    Omit<Fact, 'evidenceIds'> & {
      citations: string[]
      missingEvidenceCount: number
      missingEvidenceIds: string[]
      state: FactStateKey
    }
  >
  issues: Issue[]
  integrity: PackageIntegrity
  auditTrail: AuditEvent[]
}

export interface ImportedEvidenceInput {
  title: string
  kind: EvidenceKind
  source: string
  statedDate: string
  excerpt: string
  fileName: string
  fileSize: number
  origin: Evidence['origin']
}
