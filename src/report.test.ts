import { describe, expect, it } from 'vitest';
import { createReport, renderReportHtml } from './report.js';
import { DEFAULT_RULES, type ArchiveFile } from './types.js';

const files: ArchiveFile[] = [{
  id: '案卷/a.txt',
  path: '案卷/a.txt',
  name: 'a.txt',
  directory: '案卷',
  extension: 'txt',
  mimeType: 'text/plain',
  kind: 'text',
  size: 12,
  lastModified: 0,
  sha256: 'abc123',
}];

describe('report export', () => {
  it('creates machine-readable and escaped readable reports', () => {
    const report = createReport({
      archiveName: '<script>alert(1)</script>',
      files,
      directories: [],
      tree: {
        path: '',
        name: 'root',
        kind: 'directory',
        size: 12,
        fileCount: 1,
        children: [],
      },
      startedAt: '2026-12-01T00:00:00.000Z',
      completedAt: '2026-12-01T00:00:01.000Z',
      durationMs: 1000,
      rules: DEFAULT_RULES,
      validation: {
        findings: [],
        checks: [],
        duplicateGroups: 0,
        duplicateWastedBytes: 0,
      },
      limitations: ['测试限制'],
      emptyDirectoryDetection: true,
    });
    const html = renderReportHtml(report);
    expect(report.schema).toBe('archive-catalog-report/v1');
    expect(report.summary.fileCount).toBe(1);
    expect(report.capabilities.emptyDirectoryDetection).toBe(true);
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('abc123');
    expect(JSON.parse(JSON.stringify(report)).files[0].sha256).toBe('abc123');
  });
});
