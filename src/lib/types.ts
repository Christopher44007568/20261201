export type EntryType =
  | 'article'
  | 'book'
  | 'inbook'
  | 'incollection'
  | 'inproceedings'
  | 'thesis'
  | 'report'
  | 'misc'
  | 'other'

export type SourceFormat = 'bibtex' | 'ris' | 'table'

export type CanonicalField =
  | 'key'
  | 'type'
  | 'authors'
  | 'year'
  | 'title'
  | 'journal'
  | 'volume'
  | 'issue'
  | 'pages'
  | 'publisher'
  | 'place'
  | 'doi'
  | 'url'
  | 'abstract'
  | 'language'
  | 'keywords'

export interface Author {
  raw: string
  family: string
  given: string
}

export interface BibEntry {
  id: string
  key: string
  type: EntryType
  authors: Author[]
  year: string
  title: string
  journal: string
  volume: string
  issue: string
  pages: string
  publisher: string
  place: string
  doi: string
  url: string
  abstract: string
  language: string
  keywords: string[]
  rawFields: Record<string, string>
  sourceId: string
  sourceFormat: SourceFormat
}

export type IssueSeverity = 'error' | 'warning'

export type IssueCode =
  | 'MISSING_AUTHOR'
  | 'MISSING_YEAR'
  | 'MISSING_TITLE'
  | 'MISSING_VOLUME'
  | 'MISSING_ISSUE'
  | 'MISSING_DOI'
  | 'MISSING_KEY'
  | 'DUPLICATE_KEY'
  | 'INVALID_YEAR'
  | 'INVALID_DOI'
  | 'INVALID_PAGES'
  | 'UNCITED_KEY'
  | 'CITATION_MISSING'
  | 'KEY_SYNC_CHANGED'
  | 'DUPLICATE_RECORD'

export interface EntryIssue {
  code: IssueCode
  severity: IssueSeverity
  message: string
}

export interface SourceFile {
  id: string
  name: string
  format: SourceFormat
  importedAt: number
  entryCount: number
}

export interface MergeGroup {
  id: string
  fingerprint: string
  entryIds: string[]
  primaryId: string
}

export interface FieldMapping {
  column: string
  field: CanonicalField | ''
}

export interface TableImportConfig {
  delimiter: string
  hasHeader: boolean
  mappings: FieldMapping[]
  keyTemplate: string
}

export interface AppState {
  entries: BibEntry[]
  sources: SourceFile[]
  issues: Record<string, EntryIssue[]>
  mergeGroups: MergeGroup[]
  mappingProfiles: Record<SourceFormat, FieldMapping[]>
}
