import type { ExtractionHit } from '../types.js';

export function hitsToJson(hits: ExtractionHit[]): string {
  return JSON.stringify(
    hits.map((hit) => ({
      id: hit.id,
      label: hit.label,
      ruleId: hit.ruleId,
      docId: hit.docId,
      docName: hit.docName,
      line: hit.start.line + 1,
      column: hit.start.column + 1,
      startOffset: hit.start.offset,
      endOffset: hit.end.offset,
      match: hit.match,
      evidence: hit.evidence,
      priority: hit.priority,
      conflictGroup: hit.conflictGroup,
      decision: hit.decision,
    })),
    null,
    2,
  );
}

export function hitsToCsv(hits: ExtractionHit[]): string {
  const header = [
    'label',
    'docName',
    'line',
    'column',
    'startOffset',
    'endOffset',
    'match',
    'evidence',
    'priority',
    'conflictGroup',
    'decision',
  ];
  const rows = hits.map((hit) =>
    [
      hit.label,
      hit.docName,
      String(hit.start.line + 1),
      String(hit.start.column + 1),
      String(hit.start.offset),
      String(hit.end.offset),
      hit.match,
      hit.evidence,
      String(hit.priority),
      hit.conflictGroup ?? '',
      hit.decision,
    ]
      .map(csvEscape)
      .join(','),
  );
  return [header.join(','), ...rows].join('\r\n');
}

function csvEscape(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}
