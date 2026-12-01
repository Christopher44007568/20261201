import { FILE_KIND_LABELS, formatBytes } from './file-types.js';
import type {
  ArchiveDirectory,
  ArchiveFile,
  CatalogReport,
  CatalogRules,
  Finding,
  TreeNode,
} from './types.js';
import type { ValidationResult } from './validation.js';

interface ReportInput {
  archiveName: string;
  files: ArchiveFile[];
  directories: ArchiveDirectory[];
  tree: TreeNode;
  startedAt: string;
  completedAt: string;
  durationMs: number;
  rules: CatalogRules;
  validation: ValidationResult;
  limitations: string[];
  emptyDirectoryDetection: boolean;
}

export function createReport(input: ReportInput): CatalogReport {
  const totalBytes = input.files.reduce((sum, file) => sum + file.size, 0);
  return {
    schema: 'archive-catalog-report/v1',
    archiveName: input.archiveName,
    generatedAt: new Date().toISOString(),
    startedAt: input.startedAt,
    completedAt: input.completedAt,
    durationMs: Math.round(input.durationMs),
    summary: {
      fileCount: input.files.length,
      directoryCount: input.directories.length,
      emptyDirectoryCount: input.directories.filter((directory) => directory.isEmpty).length,
      totalBytes,
      totalFindings: input.validation.findings.length,
      duplicateGroups: input.validation.duplicateGroups,
      duplicateWastedBytes: input.validation.duplicateWastedBytes,
    },
    capabilities: {
      emptyDirectoryDetection: input.emptyDirectoryDetection,
    },
    findings: input.validation.findings,
    checks: input.validation.checks,
    rules: input.rules,
    tree: input.tree,
    files: input.files,
    directories: input.directories,
    limitations: input.limitations,
  };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function severityLabel(severity: Finding['severity']): string {
  if (severity === 'error') return '错误';
  if (severity === 'warning') return '警告';
  return '提示';
}

function stateLabel(state: CatalogReport['checks'][number]['state']): string {
  if (state === 'passed') return '通过';
  if (state === 'failed') return '有问题';
  if (state === 'error') return '执行错误';
  return '跳过';
}

function findingRows(findings: Finding[]): string {
  if (!findings.length) {
    return '<tr><td colspan="3" class="empty">未发现问题</td></tr>';
  }
  return findings.map((finding) => `
    <tr>
      <td><span class="badge ${escapeHtml(finding.severity)}">${severityLabel(finding.severity)}</span></td>
      <td><strong>${escapeHtml(finding.title)}</strong><br><span class="muted">${escapeHtml(finding.message)}</span></td>
      <td>${finding.paths.map((path) => `<code>${escapeHtml(path)}</code>`).join('<br>') || '—'}</td>
    </tr>`).join('');
}

export function renderReportHtml(report: CatalogReport): string {
  const checkRows = report.checks.map((check) => `
    <tr>
      <td>${escapeHtml(check.label)}</td>
      <td><span class="state ${check.state}">${stateLabel(check.state)}</span></td>
      <td>${check.findingCount}</td>
      <td>${escapeHtml(check.message)}</td>
    </tr>`).join('');
  const fileRows = report.files.map((file) => `
    <tr>
      <td><code>${escapeHtml(file.path)}</code></td>
      <td>${escapeHtml(FILE_KIND_LABELS[file.kind])}</td>
      <td class="number">${formatBytes(file.size)}</td>
      <td><code class="hash">${escapeHtml(file.sha256 || file.hashError || '—')}</code></td>
    </tr>`).join('');
  const limitations = report.limitations.length
    ? `<section><h2>扫描限制</h2><ul>${report.limitations.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul></section>`
    : '';
  const generated = new Date(report.generatedAt).toLocaleString('zh-CN', { hour12: false });

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>档案编目报告 · ${escapeHtml(report.archiveName)}</title>
  <style>
    :root { color-scheme: light; --ink:#17211b; --muted:#657169; --line:#dce3dc; --paper:#f4f6f2; --accent:#2f6b4f; }
    * { box-sizing: border-box; }
    body { margin:0; background:var(--paper); color:var(--ink); font:14px/1.6 "Noto Sans SC","Microsoft YaHei",sans-serif; }
    main { max-width:1180px; margin:0 auto; padding:40px 28px 64px; }
    h1 { font-size:30px; margin:0 0 4px; letter-spacing:-.03em; }
    h2 { font-size:19px; margin:0 0 14px; }
    section { background:#fff; border:1px solid var(--line); border-radius:14px; padding:22px; margin-top:18px; }
    .kicker { color:var(--accent); font-weight:700; font-size:12px; letter-spacing:.12em; text-transform:uppercase; }
    .meta,.muted { color:var(--muted); }
    .cards { display:grid; grid-template-columns:repeat(5,1fr); gap:12px; margin-top:22px; }
    .card { background:#fff; border:1px solid var(--line); border-radius:12px; padding:16px; }
    .card strong { display:block; font-size:24px; line-height:1.2; }
    .card span { color:var(--muted); font-size:12px; }
    table { width:100%; border-collapse:collapse; }
    th,td { text-align:left; padding:10px 12px; border-bottom:1px solid var(--line); vertical-align:top; }
    th { font-size:12px; color:var(--muted); font-weight:600; }
    tr:last-child td { border-bottom:0; }
    code { font:12px/1.5 "SFMono-Regular",Consolas,monospace; overflow-wrap:anywhere; }
    .hash { font-size:11px; color:#425148; }
    .number { text-align:right; white-space:nowrap; }
    .badge,.state { display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:700; white-space:nowrap; }
    .badge.error { background:#fbe7e5; color:#9c332b; }
    .badge.warning { background:#fff1d8; color:#865d13; }
    .badge.info { background:#e7f0eb; color:#2f6b4f; }
    .state.passed { background:#e3f2e8; color:#25623f; }
    .state.failed,.state.error { background:#fbe7e5; color:#9c332b; }
    .state.skipped { background:#eef0ee; color:#657169; }
    .empty { text-align:center; color:var(--muted); padding:28px; }
    .two-col { display:grid; grid-template-columns:1.15fr .85fr; gap:18px; }
    ul { margin:0; padding-left:20px; }
    @media (max-width:760px) { .cards { grid-template-columns:repeat(2,1fr); } .two-col { grid-template-columns:1fr; } }
    @media print { body { background:#fff; } main { max-width:none; padding:0; } section,.card { break-inside:avoid; } }
  </style>
</head>
<body>
<main>
  <div class="kicker">Archive catalog report</div>
  <h1>${escapeHtml(report.archiveName)}</h1>
  <div class="meta">生成于 ${escapeHtml(generated)} · 规则「${escapeHtml(report.rules.name || '未命名规则')}」 · 格式 ${report.schema}</div>
  <div class="cards">
    <div class="card"><strong>${report.summary.fileCount.toLocaleString('zh-CN')}</strong><span>文件</span></div>
    <div class="card"><strong>${report.summary.directoryCount.toLocaleString('zh-CN')}</strong><span>目录</span></div>
    <div class="card"><strong>${formatBytes(report.summary.totalBytes)}</strong><span>总大小</span></div>
    <div class="card"><strong>${report.summary.totalFindings}</strong><span>校验问题</span></div>
    <div class="card"><strong>${report.summary.duplicateGroups}</strong><span>重复内容组</span></div>
  </div>
  <section>
    <h2>校验结果</h2>
    <table><thead><tr><th>检查项</th><th>状态</th><th>问题数</th><th>说明</th></tr></thead>
    <tbody>${checkRows}</tbody></table>
  </section>
  <section>
    <h2>问题明细</h2>
    <table><thead><tr><th>级别</th><th>问题</th><th>相关路径</th></tr></thead>
    <tbody>${findingRows(report.findings)}</tbody></table>
  </section>
  ${limitations}
  <section>
    <h2>文件清单</h2>
    <table><thead><tr><th>相对路径</th><th>类型</th><th class="number">大小</th><th>SHA-256</th></tr></thead>
    <tbody>${fileRows}</tbody></table>
  </section>
</main>
</body>
</html>`;
}

function safeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, '_').slice(0, 80) || 'archive';
}

export function downloadText(content: string, fileName: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadReport(report: CatalogReport, format: 'json' | 'html'): void {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const base = `${safeFileName(report.archiveName)}-catalog-${timestamp}`;
  if (format === 'json') {
    downloadText(
      JSON.stringify(report, null, 2),
      `${base}.json`,
      'application/json;charset=utf-8',
    );
  } else {
    downloadText(renderReportHtml(report), `${base}.html`, 'text/html;charset=utf-8');
  }
}
