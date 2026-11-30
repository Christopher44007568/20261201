import type {
  AuditEvent,
  CitationEntry,
  Evidence,
  EvidencePackage,
  Fact,
  FactState,
  FileManifestEntry,
  Issue,
  PackageIntegrity,
} from './types'

interface PackageContext {
  caseTitle: string
  caseCode: string
  editor: string
  facts: Fact[]
  evidence: Evidence[]
  issues: Issue[]
  factStates: Record<string, FactState>
  auditTrail: AuditEvent[]
  uiEvidenceCount: number
}

export function validatePackageIntegrity(
  evidence: Evidence[],
  fileManifest: FileManifestEntry[],
  citationIndex: CitationEntry[],
  uiEvidenceCount: number,
): PackageIntegrity {
  const evidenceCitations = evidence.map((item) => item.citation)
  const manifestCitations = fileManifest.map((item) => item.citation)
  const indexCitations = citationIndex.map((item) => item.citation)
  const uniqueCitationCount = new Set(evidenceCitations).size
  const manifestEvidenceIds = new Set(fileManifest.map((item) => item.evidenceId))
  const indexEvidenceIds = new Set(citationIndex.map((item) => item.evidenceId))
  const oneToOne =
    evidence.every(
      (item) =>
        manifestEvidenceIds.has(item.id) &&
        indexEvidenceIds.has(item.id) &&
        manifestCitations.includes(item.citation) &&
        indexCitations.includes(item.citation),
    ) &&
    manifestCitations.length === new Set(manifestCitations).size &&
    indexCitations.length === new Set(indexCitations).size

  return {
    evidenceCount: evidence.length,
    fileManifestCount: fileManifest.length,
    citationCount: citationIndex.length,
    uniqueCitationCount,
    uiEvidenceCount,
    consistent:
      oneToOne &&
      evidence.length === fileManifest.length &&
      evidence.length === citationIndex.length &&
      evidence.length === uniqueCitationCount &&
      evidence.length === uiEvidenceCount,
  }
}

export function buildEvidencePackage(context: PackageContext): EvidencePackage {
  const now = new Date()
  const dateCode = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('')
  const evidenceById = new Map(context.evidence.map((item) => [item.id, item]))

  const fileManifest: FileManifestEntry[] = context.evidence.map((item, index) => ({
    index: index + 1,
    citation: item.citation,
    evidenceId: item.id,
    fileName: item.fileName,
    fileSize: item.fileSize,
    kind: item.kind,
    source: item.source,
    statedDate: item.statedDate,
  }))

  const citationIndex: CitationEntry[] = context.evidence.map((item) => ({
    citation: item.citation,
    evidenceId: item.id,
    title: item.title,
    linkedFacts: context.facts
      .filter((fact) => fact.evidenceIds.includes(item.id))
      .map((fact) => ({
        code: fact.code,
        title: fact.title,
        valid: context.factStates[fact.id]?.key !== 'invalid',
      })),
  }))

  const facts = context.facts.map((fact) => {
    const { evidenceIds, ...factData } = fact
    const citations = evidenceIds
      .map((id) => evidenceById.get(id)?.citation)
      .filter((citation): citation is string => Boolean(citation))
    const missingEvidenceIds = evidenceIds.filter((id) => !evidenceById.has(id))
    return {
      ...factData,
      citations,
      missingEvidenceCount: missingEvidenceIds.length,
      missingEvidenceIds,
      state: context.factStates[fact.id]?.key ?? 'missing',
    }
  })

  const invalidFactCount = Object.values(context.factStates).filter(
    (state) => state.key === 'invalid',
  ).length
  const missingCitationCount = context.issues.filter(
    (issue) => issue.type === 'missing',
  ).length
  const integrity = validatePackageIntegrity(
    context.evidence,
    fileManifest,
    citationIndex,
    context.uiEvidenceCount,
  )

  return {
    schemaVersion: '1.0',
    packageId: `PKG-${dateCode}-${String(context.caseCode).replace(/\W/g, '')}`,
    generatedAt: now.toISOString(),
    case: {
      title: context.caseTitle,
      caseCode: context.caseCode,
      editor: context.editor,
    },
    summary: {
      factCount: context.facts.length,
      evidenceCount: context.evidence.length,
      issueCount: context.issues.length,
      invalidFactCount,
      missingCitationCount,
    },
    fileManifest,
    citationIndex,
    facts,
    issues: context.issues,
    integrity,
    auditTrail: context.auditTrail,
  }
}

export function downloadPackage(bundle: EvidencePackage): void {
  const blob = new Blob([JSON.stringify(bundle, null, 2)], {
    type: 'application/json;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${bundle.packageId}.json`
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}
