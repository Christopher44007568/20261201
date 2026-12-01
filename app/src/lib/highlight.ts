import type { Hit } from './types';
import { FIELD_LABEL } from './fields';

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br/>');
}

export function statusClass(status: Hit['status']): string {
  if (status === 'false_positive') return 'mark fp';
  if (status === 'confirmed') return 'mark confirmed';
  return 'mark pending';
}

export function renderSection(
  content: string,
  offset: number,
  marks: { start: number; end: number; hit: Hit }[]
): string {
  let html = '';
  let cursor = 0;
  for (const mark of marks) {
    const localStart = mark.start - offset;
    const localEnd = mark.end - offset;
    if (localEnd <= 0 || localStart >= content.length) continue;
    const clampedStart = Math.max(0, localStart);
    const clampedEnd = Math.min(content.length, localEnd);
    if (clampedStart < cursor) continue;
    html += escapeHtml(content.slice(cursor, clampedStart));
    const title = `${FIELD_LABEL[mark.hit.fieldKey]} · ${mark.hit.sources
      .map((source) => `#${source.rank} ${source.ruleName}`)
      .join(' / ')}`;
    html += `<span class="${statusClass(mark.hit.status)}" title="${escapeHtml(title)}">${escapeHtml(
      content.slice(clampedStart, clampedEnd)
    )}</span>`;
    cursor = clampedEnd;
  }
  html += escapeHtml(content.slice(cursor));
  return html;
}
