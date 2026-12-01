import { computed, reactive, ref } from 'vue'
import type {
  BibEntry,
  CanonicalField,
  EntryIssue,
  FieldMapping,
  MergeGroup,
  SourceFile,
  SourceFormat
} from '../lib/types'
import { parseBibtex } from '../lib/parseBibtex'
import { parseRis } from '../lib/parseRis'
import { buildKey, parseTableEntries, parseDelimitedText, suggestMappings, type ParsedTable } from '../lib/parseTable'
import { buildMergeGroups, entryFingerprint, mergeEntries } from '../lib/dedup'
import { DEFAULT_OPTIONS, validateEntries, type ValidationOptions } from '../lib/validate'
import { renameCitationKeys, scanCitations } from '../lib/citations'
import { normalizeDoi } from '../lib/normalize'
import { loadLocal, saveLocal } from '../lib/storage'
import { parseAuthors } from '../lib/authors'

function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

const state = reactive({
  entries: [] as BibEntry[],
  sources: [] as SourceFile[],
  issues: {} as Record<string, EntryIssue[]>,
  mergeGroups: [] as MergeGroup[],
  options: { ...DEFAULT_OPTIONS } as ValidationOptions,
  documentText: '',
  renames: [] as Array<{ from: string; to: string }>,
  pendingTable: null as (ParsedTable & { sourceId: string; name: string; delimiter: string; rawText: string }) | null,
  tableMappings: [] as FieldMapping[],
  keyTemplate: '{author}{year}-{n}',
  citationUnresolved: [] as string[]
})

const hydrated = ref(false)

function persist() {
  saveLocal('state', {
    entries: state.entries,
    sources: state.sources,
    options: state.options,
    documentText: state.documentText,
    renames: state.renames,
    keyTemplate: state.keyTemplate
  })
}

function hydrate() {
  if (hydrated.value) return
  hydrated.value = true
  const saved = loadLocal<Partial<typeof state> | null>('state', null)
  if (saved) {
    state.entries = saved.entries ?? []
    state.sources = saved.sources ?? []
    state.options = { ...DEFAULT_OPTIONS, ...saved.options }
    state.documentText = saved.documentText ?? ''
    state.renames = saved.renames ?? []
    state.keyTemplate = saved.keyTemplate ?? state.keyTemplate
  }
  runValidation()
}

function runValidation() {
  state.mergeGroups = buildMergeGroups(state.entries)
  const knownKeys = new Set(state.entries.map((entry) => entry.key).filter(Boolean))
  const scan = scanCitations(state.documentText, knownKeys)
  state.citationUnresolved = scan.unresolved
  state.issues = validateEntries(state.entries, state.mergeGroups, scan.uniqueKeys, state.options)
  persist()
}

function detectFormat(name: string): SourceFormat {
  const lower = name.toLowerCase()
  if (lower.endsWith('.bib') || lower.endsWith('.bibtex')) return 'bibtex'
  if (lower.endsWith('.ris') || lower.endsWith('.nbib')) return 'ris'
  return 'table'
}

function importText(name: string, text: string, format: SourceFormat) {
  const sourceId = createId('src')
  let entries: BibEntry[] = []
  if (format === 'bibtex') {
    entries = parseBibtex(text, sourceId)
  } else if (format === 'ris') {
    entries = parseRis(text, sourceId)
  }
  if (entries.length === 0 && format !== 'table') {
    return { imported: 0, sourceId }
  }
  if (format !== 'table') {
    state.entries.push(...entries)
    state.sources.push({ id: sourceId, name, format, importedAt: Date.now(), entryCount: entries.length })
    runValidation()
  }
  return { imported: entries.length, sourceId }
}

function prepareTableImport(name: string, text: string, delimiter?: string) {
  const sourceId = createId('src')
  const detected = delimiter ?? '\t'
  const table = parseDelimitedText(text, detected)
  state.pendingTable = { ...table, sourceId, name, delimiter: detected, rawText: text }
  state.tableMappings = suggestMappings(table.headers)
  return table
}

function commitTableImport() {
  const pending = state.pendingTable
  if (!pending) return 0
  const entries = parseTableEntries(
    { headers: pending.headers, rows: pending.rows },
    state.tableMappings,
    pending.sourceId,
    state.keyTemplate
  )
  state.entries.push(...entries)
  state.sources.push({
    id: pending.sourceId,
    name: pending.name,
    format: 'table',
    importedAt: Date.now(),
    entryCount: entries.length
  })
  state.pendingTable = null
  runValidation()
  return entries.length
}

function updateEntry(id: string, patch: Partial<BibEntry>) {
  const index = state.entries.findIndex((entry) => entry.id === id)
  if (index === -1) return
  const current = state.entries[index]
  const previousKey = current.key
  const next: BibEntry = { ...current, ...patch }
  if (patch.authors === undefined && patch.year === undefined && !patch.key) {
    next.key = previousKey
  }
  if (patch.doi) next.doi = normalizeDoi(patch.doi)
  state.entries[index] = next
  if (patch.key && patch.key !== previousKey) {
    state.renames.push({ from: previousKey, to: patch.key })
    state.documentText = renameCitationKeys(state.documentText, new Map([[previousKey, patch.key]]))
  }
  runValidation()
}

function updateEntryField(id: string, field: CanonicalField, value: string) {
  const entry = state.entries.find((item) => item.id === id)
  if (!entry) return
  if (field === 'authors') {
    updateEntry(id, { authors: parseAuthors(value) })
    return
  }
  if (field === 'keywords') {
    updateEntry(id, { keywords: value.split(/[,;，；]/).map((item) => item.trim()).filter(Boolean) })
    return
  }
  updateEntry(id, { [field]: value } as Partial<BibEntry>)
}

function mergeGroup(groupId: string, keepId?: string) {
  const group = state.mergeGroups.find((item) => item.id === groupId)
  if (!group) return
  const primaryId = keepId ?? group.primaryId
  const groupEntries = state.entries.filter((entry) => group.entryIds.includes(entry.id))
  const merged = mergeEntries(groupEntries, primaryId)
  const remainingKeys = new Map<string, string>()
  for (const entry of groupEntries) {
    if (entry.id !== primaryId && entry.key !== merged.key) {
      remainingKeys.set(entry.key, merged.key)
    }
  }
  if (remainingKeys.size > 0) {
    state.documentText = renameCitationKeys(state.documentText, remainingKeys)
    for (const [from, to] of remainingKeys) state.renames.push({ from, to })
  }
  const removeIds = new Set(group.entryIds.filter((id) => id !== primaryId))
  state.entries = state.entries.filter((entry) => !removeIds.has(entry.id))
  const primaryIndex = state.entries.findIndex((entry) => entry.id === primaryId)
  if (primaryIndex >= 0) state.entries[primaryIndex] = merged
  runValidation()
}

function removeEntry(id: string) {
  state.entries = state.entries.filter((entry) => entry.id !== id)
  runValidation()
}

function removeSource(sourceId: string) {
  state.entries = state.entries.filter((entry) => entry.sourceId !== sourceId)
  state.sources = state.sources.filter((source) => source.id !== sourceId)
  runValidation()
}

function setDocumentText(text: string) {
  state.documentText = text
  runValidation()
}

function generateMissingKeys() {
  for (const entry of state.entries) {
    if (!entry.key) {
      const generated = buildKey(state.keyTemplate, entry.authors.map((a) => a.raw).join(' and '), entry.year, 0)
      entry.key = uniqueKey(generated, entry.id)
    }
  }
  runValidation()
}

function uniqueKey(base: string, selfId: string): string {
  const used = new Set(state.entries.filter((entry) => entry.id !== selfId).map((entry) => entry.key))
  if (!used.has(base)) return base
  let counter = 2
  while (used.has(`${base}-${counter}`)) counter += 1
  return `${base}-${counter}`
}

function resetAll() {
  state.entries = []
  state.sources = []
  state.issues = {}
  state.mergeGroups = []
  state.documentText = ''
  state.renames = []
  state.pendingTable = null
  state.citationUnresolved = []
  localStorage.removeItem('ref-check-desk:state')
}

const visibleEntries = computed(() => state.entries)
const issueCount = computed(() => {
  const all = Object.values(state.issues).flat()
  return {
    errors: all.filter((item) => item.severity === 'error').length,
    warnings: all.filter((item) => item.severity === 'warning').length
  }
})
const duplicateCount = computed(() => state.mergeGroups.length)

export function useLibrary() {
  hydrate()
  return {
    state,
    visibleEntries,
    issueCount,
    duplicateCount,
    runValidation,
    importText,
    detectFormat,
    prepareTableImport,
    commitTableImport,
    updateEntry,
    updateEntryField,
    mergeGroup,
    removeEntry,
    removeSource,
    setDocumentText,
    generateMissingKeys,
    resetAll,
    fingerprintOf: entryFingerprint
  }
}
