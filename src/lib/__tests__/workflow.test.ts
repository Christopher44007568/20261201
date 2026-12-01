import { describe, expect, it } from 'vitest'
import { parseBibtex } from '../parseBibtex'
import { buildMergeGroups, entryFingerprint, mergeEntries } from '../dedup'
import { validateEntries, DEFAULT_OPTIONS } from '../validate'
import { scanCitations, renameCitationKeys } from '../citations'
import { toBibtex } from '../exporters'

const bib = String.raw`
@article{smith2024deep,
  author = {Smith, John and Garcia, Maria},
  title = {Deep Learning for Matching},
  journal = {JIS}, year = {2024}, volume = {48}, number = {3},
  pages = {312-328}, doi = {10.1177/abc}
}
@article{smith2024deep_dup,
  author = {Smith, J. and Garcia, M.},
  title = {Deep learning for matching},
  journal = {JIS}, year = {2024}, volume = {48}, number = {3},
  pages = {312-328}, doi = {10.1177/ABC}
}
@article{li2023,
  author = {Li, Wei},
  title = {Another Paper},
  journal = {JDL}, year = {2023}, doi = {bad-doi}
}
@misc{broken,
  title = {Missing Author and Year}
}
`

describe('duplicate merging', () => {
  const entries = parseBibtex(bib, 'src')
  it('groups DOI duplicates case-insensitively into one merge group', () => {
    const groups = buildMergeGroups(entries)
    expect(groups).toHaveLength(1)
    expect(groups[0].entryIds).toHaveLength(2)
    expect(entryFingerprint(entries[0])).toBe(entryFingerprint(entries[1]))
  })
  it('reports a single duplicate issue per entry rather than repeated noise', () => {
    const groups = buildMergeGroups(entries)
    const cited = new Set(entries.map((e) => e.key))
    const issues = validateEntries(entries, groups, cited, DEFAULT_OPTIONS)
    const dupIssues = Object.values(issues).flat().filter((i) => i.code === 'DUPLICATE_RECORD')
    expect(dupIssues).toHaveLength(2)
    expect(dupIssues.every((i) => i.message.includes('同一核对组'))).toBe(true)
  })
  it('merges fields and keeps a single surviving record', () => {
    const merged = mergeEntries(entries.slice(0, 2), entries[0].id)
    expect(merged.key).toBe('smith2024deep')
    expect(merged.title).toContain('Deep Learning')
    expect(merged.doi).toBe('10.1177/abc')
  })
})

describe('field validation', () => {
  const entries = parseBibtex(bib, 'src')
  const groups = buildMergeGroups(entries)
  const issues = validateEntries(entries, groups, new Set(['smith2024deep', 'smith2024deep_dup']), DEFAULT_OPTIONS)
  it('flags missing author and year', () => {
    const broken = entries.find((e) => e.key === 'broken')!
    const codes = issues[broken.id].map((i) => i.code)
    expect(codes).toContain('MISSING_AUTHOR')
    expect(codes).toContain('MISSING_YEAR')
  })
  it('flags invalid DOI and uncited keys', () => {
    const li = entries.find((e) => e.key === 'li2023')!
    const codes = issues[li.id].map((i) => i.code)
    expect(codes).toContain('INVALID_DOI')
    expect(codes).toContain('UNCITED_KEY')
  })
  it('accepts en-dash and double-hyphen page ranges', () => {
    const smith = entries.find((e) => e.key === 'smith2024deep')!
    const codes = issues[smith.id].map((i) => i.code)
    expect(codes.includes('INVALID_PAGES')).toBe(false)
  })
  it('exports repaired entries back to valid BibTeX', () => {
    buildMergeGroups(entries)
    const output = toBibtex(entries)
    expect(output).toContain('@article{smith2024deep,')
    expect(output).toContain('doi = {10.1177/abc}')
  })
})

describe('citation key synchronization', () => {
  const manuscript = 'See \\cite{smith2024deep, li2023} and \\parencite{smith2024deep_dup}.'
  it('scans nested citation commands and lists unresolved keys', () => {
    const known = new Set(['smith2024deep'])
    const scan = scanCitations(manuscript, known)
    expect(scan.uniqueKeys.size).toBe(3)
    expect(scan.unresolved.sort()).toEqual(['li2023', 'smith2024deep_dup'])
  })
  it('renames every occurrence including grouped citations', () => {
    const renames = new Map([
      ['smith2024deep', 'smith2024matching'],
      ['smith2024deep_dup', 'smith2024matching']
    ])
    const updated = renameCitationKeys(manuscript, renames)
    expect(updated).toContain('\\cite{smith2024matching, li2023}')
    expect(updated).toContain('\\parencite{smith2024matching}')
    expect(updated.includes('smith2024deep')).toBe(false)
  })
})
