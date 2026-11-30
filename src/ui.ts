import { html, nothing, type TemplateResult } from 'lit';
import type { CandidateEvidence, FileRecord, ScanSession } from './types';
import { formatBytes } from './grouping';

export function formatDate(timestamp: number, withTime = true): string {
  if (!timestamp) return '未知';
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(new Date(timestamp));
}

export function shortHash(hash: string | null): string {
  if (!hash) return '—';
  return `${hash.slice(0, 12)}…${hash.slice(-8)}`;
}

export function phaseLabel(session: ScanSession): string {
  if (session.phase === 'complete') return '审计完成';
  if (session.phase === 'paused') return '已暂停';
  if (session.stage1Complete) return '阶段 2 · 完整 SHA-256';
  return '阶段 1 · 分块摘要';
}

export function progressOf(session: ScanSession): number {
  if (session.phase === 'complete') return 100;
  if (!session.stage1Complete) {
    return session.totalFiles > 0 ? (session.stage1Processed / session.totalFiles) * 50 : 0;
  }
  if (session.stage2Total > 0) {
    return 50 + Math.min(50, (session.stage2Processed / session.stage2Total) * 50);
  }
  return 50;
}

export function renderHashEvidence(record: FileRecord | CandidateEvidence['keeper']): TemplateResult {
  return html`
    <dl class="hash-grid">
      <div>
        <dt>分块摘要</dt>
        <dd title=${record.chunkDigest ?? ''}>${shortHash(record.chunkDigest)}</dd>
      </div>
      <div>
        <dt>全文 SHA-256</dt>
        <dd title=${record.fullDigest ?? ''}>${shortHash(record.fullDigest)}</dd>
      </div>
    </dl>
  `;
}

export function renderFileLine(record: FileRecord, tag?: string): TemplateResult {
  return html`
    <div class="file-line">
      <div class="file-main">
        <span class="file-path" title=${record.displayPath}>${record.displayPath}</span>
        ${tag ? html`<span class="mini-tag">${tag}</span>` : nothing}
      </div>
      <div class="file-meta">
        <span>${formatBytes(record.size)}</span>
        <span>${formatDate(record.lastModified)}</span>
        <code title=${record.fullDigest ?? ''}>${shortHash(record.fullDigest)}</code>
      </div>
    </div>
  `;
}

export function renderEmpty(
  title: string,
  description: string,
  kind: 'good' | 'neutral' = 'neutral',
): TemplateResult {
  return html`
    <div class="empty-state ${kind}">
      <span class="empty-mark">${kind === 'good' ? '✓' : '○'}</span>
      <div>
        <h3>${title}</h3>
        <p>${description}</p>
      </div>
    </div>
  `;
}
