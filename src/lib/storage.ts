import { SAMPLE_RECORDS } from '../data/sampleRecords'
import type {
  CandidateDecision,
  InstitutionRecord,
  MergeSnapshot,
  ScreeningOptions,
} from '../types'
import { DEFAULT_SCREENING_OPTIONS } from './matcher'

const STORAGE_KEY = 'minglu-qingyuan-workspace-v1'

export interface WorkspaceState {
  version: 1
  records: InstitutionRecord[]
  decisions: Record<string, CandidateDecision>
  mergeSnapshots: Record<string, MergeSnapshot>
  options: ScreeningOptions
  savedAt: string
}

export function initialWorkspace(): WorkspaceState {
  return {
    version: 1,
    records: SAMPLE_RECORDS.map((record) => ({
      ...record,
      aliases: [...record.aliases],
    })),
    decisions: {},
    mergeSnapshots: {},
    options: { ...DEFAULT_SCREENING_OPTIONS },
    savedAt: new Date().toISOString(),
  }
}

function isWorkspaceState(value: unknown): value is WorkspaceState {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<WorkspaceState>
  return (
    candidate.version === 1 &&
    Array.isArray(candidate.records) &&
    typeof candidate.decisions === 'object' &&
    candidate.decisions !== null
  )
}

export function loadWorkspace(): WorkspaceState {
  try {
    const serialized = localStorage.getItem(STORAGE_KEY)
    if (!serialized) return initialWorkspace()
    const parsed: unknown = JSON.parse(serialized)
    if (!isWorkspaceState(parsed)) return initialWorkspace()
    return {
      ...parsed,
      mergeSnapshots: parsed.mergeSnapshots ?? {},
      options: { ...DEFAULT_SCREENING_OPTIONS, ...parsed.options },
    }
  } catch {
    return initialWorkspace()
  }
}

export function saveWorkspace(state: WorkspaceState): boolean {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...state, savedAt: new Date().toISOString() }),
    )
    return true
  } catch {
    return false
  }
}

export function clearWorkspace(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // The in-memory reset still remains usable when storage is unavailable.
  }
}

export function downloadTextFile(content: string, fileName: string, mime = 'text/csv'): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}
