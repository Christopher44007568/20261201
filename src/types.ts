export type DocId = 'zh' | 'en'

export type NumberMode = 'auto' | 'manual' | 'none'

export type GroupStatus = 'matched' | 'review' | 'missing-zh' | 'missing-en'

export type RefStatus = 'resolved' | 'warning' | 'broken'

export interface Heading {
  id: string
  docId: DocId
  level: 1 | 2 | 3 | 4
  title: string
  numberMode: NumberMode
  manualNumber: string
  body: string
  position: number
}

export interface HeadingGroup {
  id: string
  zh: string[]
  en: string[]
  confidence: number
  origin: 'seed' | 'manual' | 'auto'
  locked: boolean
  note: string
}

export interface CrossReference {
  id: string
  docId: DocId
  fromHeadingId: string
  targetHeadingId: string
  context: string
  marker: string
}

export interface DocMeta {
  id: DocId
  title: string
  fileName: string
  language: string
  shortLanguage: string
  editedAt: string
}

export interface DeskState {
  revision: number
  headings: Heading[]
  groups: HeadingGroup[]
  references: CrossReference[]
  selectedGroupId: string | null
  docs: Record<DocId, DocMeta>
}

export interface HeadingView extends Heading {
  displayNumber: string
  groupId: string | null
  counterpartIds: string[]
  inGroupCount: number
  duplicateCount: number
}

export interface ReferenceView extends CrossReference {
  status: RefStatus
  sourceTitle: string
  targetTitle: string
  targetDisplayNumber: string
  counterpartSourceId: string | null
  counterpartTargetId: string | null
  message: string
}

export interface GroupView {
  group: HeadingGroup
  zh: HeadingView[]
  en: HeadingView[]
  status: GroupStatus
  label: string
  confidence: number
  issue: string
  refs: ReferenceView[]
}

export interface RecomputeScope {
  reason: string
  tocIds: string[]
  refIds: string[]
  groupIds: string[]
  summary: string
}

export interface DeskSnapshot {
  revision: number
  headings: Heading[]
  groups: HeadingGroup[]
  references: CrossReference[]
  selectedGroupId: string | null
  docs: Record<DocId, DocMeta>
}

export interface DraftEdit {
  title: string
  level: Heading['level']
  numberMode: NumberMode
  manualNumber: string
  body: string
}
