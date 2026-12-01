import { describe, expect, it } from 'vitest';
import type { ArchiveDirectory, ArchiveFile, CatalogRules } from './types.js';
import { validateArchive } from './validation.js';

function file(path: string, size = 100, sha256 = `hash-${path}`): ArchiveFile {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const directory = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
  return {
    id: path,
    path,
    name,
    directory,
    extension: name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : '',
    mimeType: 'application/octet-stream',
    kind: 'other',
    size,
    lastModified: 0,
    sha256,
  };
}

function directory(path: string, isEmpty = false): ArchiveDirectory {
  return {
    path,
    name: path.slice(path.lastIndexOf('/') + 1),
    depth: path.split('/').length,
    fileCount: isEmpty ? 0 : 1,
    totalBytes: isEmpty ? 0 : 100,
    isEmpty,
  };
}

const rules: CatalogRules = {
  version: 1,
  name: '测试规则',
  ignore: [],
  checks: {
    missingPages: {
      enabled: true,
      rules: [{
        id: '案卷页码',
        directory: '案卷',
        pattern: '^页-(\\d{3})\\.jpg$',
        start: 1,
        end: 5,
      }],
    },
    namingConflicts: {
      enabled: true,
      scope: '.',
      caseInsensitive: true,
      unicodeNormalize: true,
    },
    emptyDirectories: { enabled: true },
    duplicates: { enabled: true, minSize: 1 },
  },
};

describe('validateArchive', () => {
  it('detects all four issue classes in one pass', () => {
    const files = [
      file('案卷/页-001.jpg', 20, 'same'),
      file('案卷/页-002.jpg', 20, 'same'),
      file('案卷/页-005.jpg', 20, 'page-five'),
      file('案卷/封面.jpg', 20, 'cover'),
      file('案卷/封面.JPG', 20, 'cover-upper'),
    ];
    const result = validateArchive(files, [directory('案卷'), directory('空盒', true)], rules);

    expect(result.findings.some((finding) => finding.check === 'missing-pages')).toBe(true);
    expect(result.findings.some((finding) => finding.check === 'naming-conflict')).toBe(true);
    expect(result.findings.some((finding) => finding.check === 'empty-directory')).toBe(true);
    expect(result.findings.some((finding) => finding.check === 'duplicate-content')).toBe(true);
    expect(result.duplicateGroups).toBe(1);
    expect(result.checks).toHaveLength(4);
    expect(result.checks.every((check) => check.state === 'failed')).toBe(true);
  });

  it('reports a missing page range without aborting later checks', () => {
    const result = validateArchive(
      [file('案卷/页-001.jpg'), file('案卷/页-002.jpg'), file('空盒/a.txt')],
      [directory('案卷'), directory('空盒', true), directory('遗漏', true)],
      rules,
    );
    const missing = result.findings.find((finding) => finding.check === 'missing-pages');
    expect(missing?.details?.missingPages).toEqual([3, 4, 5]);
    expect(result.findings.filter((finding) => finding.check === 'empty-directory')).toHaveLength(2);
  });

  it('isolates a broken page rule from the remaining rule set', () => {
    const broken: CatalogRules = structuredClone(rules);
    broken.checks.missingPages?.rules.push({
      id: '损坏的正则',
      directory: '案卷',
      pattern: '(',
      start: 1,
      end: 2,
    });
    const result = validateArchive(
      [file('案卷/页-001.jpg'), file('空盒/a.txt')],
      [directory('案卷'), directory('空盒', true)],
      broken,
    );
    expect(result.findings.some((finding) => finding.check === 'rule-error')).toBe(true);
    expect(result.checks.find((check) => check.id === 'missing-pages')?.state).toBe('error');
    expect(result.checks.find((check) => check.id === 'empty-directory')?.state).toBe('failed');
  });

  it('rejects a page pattern without a capture group but keeps other checks running', () => {
    const invalid: CatalogRules = structuredClone(rules);
    if (invalid.checks.missingPages) {
      invalid.checks.missingPages.rules = [{
        id: '没有页码组',
        directory: '案卷',
        pattern: '^页-\\d{3}\\.jpg$',
        start: 1,
        end: 3,
      }];
    }
    const result = validateArchive(
      [file('案卷/页-001.jpg'), file('空盒/a.txt')],
      [directory('案卷'), directory('空盒', true)],
      invalid,
    );
    expect(result.findings.find((finding) => finding.check === 'rule-error')?.message)
      .toContain('捕获组');
    expect(result.checks.find((check) => check.id === 'empty-directory')?.state).toBe('failed');
  });

  it('ignores excluded files and files with failed hashes', () => {
    const files = [
      file('.DS_Store', 1, 'same'),
      { ...file('案卷/a.txt', 10, 'same'), hashError: 'read failed' },
      file('案卷/b.txt', 10, 'same'),
    ];
    const ignored = structuredClone(rules);
    ignored.ignore = ['**/.DS_Store'];
    const result = validateArchive(files, [], ignored);
    expect(result.findings.some((finding) => finding.check === 'duplicate-content')).toBe(false);
  });
});
