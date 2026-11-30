export interface InstitutionRecord {
  id: string
  name: string
  aliases: string[]
  address: string
  externalId: string
  source: string
  importedAt: string
  mergedFrom?: string[]
  notes?: string
}

export type MatchTone = 'positive' | 'neutral' | 'warning'

export interface MatchSignal {
  code:
    | 'name_exact'
    | 'name_fuzzy'
    | 'abbreviation'
    | 'alias'
    | 'address_exact'
    | 'address_reordered'
    | 'address_partial'
    | 'external_id'
    | 'external_id_conflict'
    | 'region'
  label: string
  detail: string
  points: number
  tone: MatchTone
}

export interface DuplicateCandidate {
  id: string
  leftId: string
  rightId: string
  score: number
  signals: MatchSignal[]
  addressTokenCount: number
}

export type CandidateStatus = 'pending' | 'merged' | 'rejected'

export interface CandidateDecision {
  candidateId: string
  status: Exclude<CandidateStatus, 'pending'>
  decidedAt: string
  mergedRecordId?: string
  leftName: string
  rightName: string
}

export interface MergeSnapshot {
  candidateId: string
  left: InstitutionRecord
  right: InstitutionRecord
  mergedId: string
  mergedAt: string
}

export type FieldChoice = 'left' | 'right' | 'union'

export interface MergeChoices {
  name: FieldChoice
  aliases: FieldChoice
  address: FieldChoice
  externalId: FieldChoice
}

export interface ImportedFileResult {
  fileName: string
  source: string
  count: number
  records: InstitutionRecord[]
  warning?: string
}

export interface CsvImportError {
  fileName: string
  message: string
}

export interface ImportSummary {
  files: ImportedFileResult[]
  errors: CsvImportError[]
}

export interface ParsedCsv {
  headers: string[]
  rows: string[][]
}

export interface ScreeningOptions {
  minScore: number
  includeAddress: boolean
  includeAbbreviation: boolean
}
