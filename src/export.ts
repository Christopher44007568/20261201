import type { AuditResult, CandidateEvidence, RetentionRules } from './types';

export function exportAsJson(result: AuditResult): string {
  return JSON.stringify(
    {
      product: '静镜 · 本地去重审计',
      generatedAt: new Date(result.generatedAt).toISOString(),
      safety: '本文件仅为待审候选清单，应用不会删除任何原文件。',
      rules: result.rules,
      summary: result.summary,
      candidates: result.candidates.map(exportEvidence),
      protectedSkips: result.protectedSkips.map(exportEvidence),
      exactGroups: result.exactGroups,
      sameNameGroups: result.sameNameGroups,
      modifiedFiles: result.modifiedFiles,
      failedFiles: result.failedFiles,
    },
    null,
    2,
  );
}

function exportEvidence(evidence: CandidateEvidence): object {
  return {
    groupId: evidence.groupId,
    path: evidence.candidate.displayPath,
    size: evidence.candidate.size,
    lastModified: new Date(evidence.candidate.lastModified).toISOString(),
    chunkDigest: evidence.candidate.chunkDigest,
    sha256: evidence.digest,
    matchedKeeper: evidence.keeper.displayPath,
    keeperSha256: evidence.keeper.fullDigest,
    rule: evidence.rule,
    protectedReason: evidence.protectedReason,
  };
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

export function exportAsCsv(result: AuditResult): string {
  const header = [
    '分组',
    '候选路径',
    '字节数',
    '修改时间',
    '分块摘要',
    '全文件SHA256',
    '保留文件',
    '保留依据',
  ];
  const rows = result.candidates.map((evidence) => [
    evidence.groupId,
    evidence.candidate.displayPath,
    evidence.candidate.size,
    new Date(evidence.candidate.lastModified).toISOString(),
    evidence.candidate.chunkDigest,
    evidence.digest,
    evidence.keeper.displayPath,
    evidence.rule,
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}

export function exportRules(rules: RetentionRules): string {
  return JSON.stringify(rules, null, 2);
}
