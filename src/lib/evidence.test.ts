import { describe, expect, it } from 'vitest'
import { seedAuditTrail, seedCase, seedEvidence, seedFacts } from '../data/seed'
import { analyzeWorkspace } from './evidence'
import { buildEvidencePackage, validatePackageIntegrity } from './package'

function packageFor(facts = seedFacts, evidence = seedEvidence, uiEvidenceCount = evidence.length) {
  const analysis = analyzeWorkspace(facts, evidence)
  return buildEvidencePackage({
    caseTitle: seedCase.title,
    caseCode: seedCase.caseCode,
    editor: seedCase.editor,
    facts,
    evidence,
    issues: analysis.issues,
    factStates: analysis.factStates,
    auditTrail: seedAuditTrail,
    uiEvidenceCount,
  })
}

describe('workspace analysis', () => {
  it('detects timeline conflict, duplicate evidence, missing and orphan citations', () => {
    const analysis = analyzeWorkspace(seedFacts, seedEvidence)

    expect(analysis.issueCounts).toEqual({
      timeline: 1,
      duplicate: 1,
      missing: 1,
      orphan: 1,
    })
    expect(analysis.factStates.fact_02.key).toBe('review')
    expect(analysis.factStates.fact_04.key).toBe('review')
    expect(analysis.factStates.fact_05.key).toBe('missing')
    expect(analysis.factStates.fact_01.key).toBe('ready')
  })

  it('invalidates every fact that references a deleted evidence item', () => {
    const remainingEvidence = seedEvidence.filter((item) => item.id !== 'ev_03')
    const analysis = analyzeWorkspace(seedFacts, remainingEvidence)

    expect(analysis.factStates.fact_02.key).toBe('invalid')
    expect(analysis.factStates.fact_02.staleEvidenceIds).toEqual(['ev_03'])
    expect(analysis.factStates.fact_06.key).toBe('invalid')
    expect(analysis.factStates.fact_06.staleEvidenceIds).toEqual(['ev_03'])
    expect(
      analysis.issues.filter((issue) => issue.type === 'missing').map((issue) => issue.title),
    ).toContain('F02 的引用已失效')
  })
})

describe('review package integrity', () => {
  it('keeps UI count, file manifest and citation index one-to-one', () => {
    const bundle = packageFor()

    expect(bundle.integrity.consistent).toBe(true)
    expect(bundle.integrity.uiEvidenceCount).toBe(7)
    expect(bundle.integrity.fileManifestCount).toBe(7)
    expect(bundle.integrity.citationCount).toBe(7)
    expect(bundle.integrity.uniqueCitationCount).toBe(7)
    expect(bundle.fileManifest.map((item) => item.citation)).toEqual([
      'E01',
      'E02',
      'E03',
      'E04',
      'E05',
      'E06',
      'E07',
    ])
    expect(bundle.citationIndex.map((item) => item.citation)).toEqual(
      bundle.fileManifest.map((item) => item.citation),
    )
  })

  it('keeps the package consistent after deletion and marks the two facts invalid', () => {
    const remainingEvidence = seedEvidence.filter((item) => item.id !== 'ev_03')
    const bundle = packageFor(seedFacts, remainingEvidence)

    expect(bundle.integrity.consistent).toBe(true)
    expect(bundle.summary.evidenceCount).toBe(6)
    expect(bundle.summary.invalidFactCount).toBe(2)
    expect(bundle.fileManifest).toHaveLength(6)
    expect(bundle.citationIndex).toHaveLength(6)
    expect(bundle.fileManifest.some((item) => item.citation === 'E03')).toBe(false)
    expect(bundle.facts.find((fact) => fact.code === 'F02')?.state).toBe('invalid')
    expect(bundle.facts.find((fact) => fact.code === 'F02')?.missingEvidenceIds).toEqual(['ev_03'])
    expect(bundle.facts.find((fact) => fact.code === 'F06')?.state).toBe('invalid')
  })

  it('fails integrity when the UI evidence count diverges', () => {
    const bundle = packageFor(seedFacts, seedEvidence, 6)

    expect(bundle.integrity.consistent).toBe(false)
    expect(bundle.integrity.uiEvidenceCount).toBe(6)
    expect(bundle.integrity.fileManifestCount).toBe(7)
  })

  it('rejects a manifest with a missing citation mapping', () => {
    const bundle = packageFor()
    const manifest = bundle.fileManifest.slice(0, -1)
    const integrity = validatePackageIntegrity(
      seedEvidence,
      manifest,
      bundle.citationIndex,
      7,
    )

    expect(integrity.consistent).toBe(false)
    expect(integrity.fileManifestCount).toBe(6)
    expect(integrity.citationCount).toBe(7)
  })
})
