import { describe, expect, it } from 'vitest';
import { buildAuditResult } from './grouping';
import type { FileRecord, RetentionRules } from './types';

const rules: RetentionRules = {
  strategy: 'oldest',
  protectedExtensions: 'raw, psd',
  protectedPathFragments: '',
  minimumCandidateBytes: 0,
};

function record(
  path: string,
  digest: string,
  options: Partial<FileRecord> = {},
): FileRecord {
  const name = path.split('/').at(-1) ?? path;
  return {
    key: `session::${path}`,
    sessionId: 'session',
    rootKey: path.split('/')[0],
    rootName: path.split('/')[0],
    relativePath: path.split('/').slice(1).join('/'),
    displayPath: path,
    name,
    size: options.size ?? 100,
    lastModified: options.lastModified ?? 1_700_000_000_000,
    chunkDigest:
      'chunkDigest' in options ? (options.chunkDigest ?? null) : `chunk-${digest}`,
    fullDigest: 'fullDigest' in options ? (options.fullDigest ?? null) : digest,
    status: options.status ?? 'ok',
    error: options.error ?? null,
    modifiedAtStage: options.modifiedAtStage ?? null,
    stage1Complete: options.stage1Complete ?? true,
    stage2Complete: options.stage2Complete ?? true,
  };
}

describe('buildAuditResult', () => {
  it('产生与输入及目录选择顺序无关的分组', () => {
    const source = [
      record('A/photos/one.jpg', 'hash-one', { size: 10 }),
      record('B/backup/one.jpg', 'hash-one', { size: 10 }),
      record('A/photos/two.jpg', 'hash-two', { size: 20 }),
      record('B/backup/two.jpg', 'hash-three', { size: 20 }),
      record('A/photos/unique.bin', 'hash-four', { size: 30 }),
    ];
    const first = buildAuditResult(source, rules);
    const second = buildAuditResult([...source].reverse(), rules);
    const third = buildAuditResult([source[3], source[0], source[4], source[2], source[1]], rules);

    expect(first.exactGroups).toEqual(second.exactGroups);
    expect(first.exactGroups).toEqual(third.exactGroups);
    expect(first.sameNameGroups).toEqual(second.sameNameGroups);
    expect(first.sameNameGroups).toEqual(third.sameNameGroups);
    expect(first.exactGroups).toHaveLength(1);
    expect(first.sameNameGroups.map((group) => group.name)).toEqual(['two.jpg']);
  });

  it('期间修改和读取失败不会沿用旧摘要进入重复组', () => {
    const result = buildAuditResult(
      [
        record('A/a.bin', 'old-a', { chunkDigest: null, fullDigest: null, status: 'modified' }),
        record('B/a.bin', 'old-b', { chunkDigest: null, fullDigest: null, status: 'read-error' }),
        record('C/c.bin', 'same', { size: 5 }),
        record('D/c.bin', 'same', { size: 5 }),
      ],
      rules,
    );

    expect(result.exactGroups).toHaveLength(1);
    expect(result.exactGroups[0].files.map((file) => file.displayPath)).toEqual([
      'C/c.bin',
      'D/c.bin',
    ]);
    expect(result.modifiedFiles).toHaveLength(1);
    expect(result.failedFiles).toHaveLength(1);
    expect(result.modifiedFiles[0].fullDigest).toBeNull();
    expect(result.failedFiles[0].chunkDigest).toBeNull();
  });

  it('按最早修改时间保留一份，并排除受保护候选', () => {
    const result = buildAuditResult(
      [
        record('A/keep.bin', 'same', { size: 100, lastModified: 300 }),
        record('B/candidate.bin', 'same', { size: 100, lastModified: 100 }),
        record('C/protected.raw', 'same', { size: 100, lastModified: 200 }),
        record('D/candidate.dat', 'same', { size: 100, lastModified: 400 }),
      ],
      rules,
    );

    expect(result.candidates.map((item) => item.candidate.displayPath)).toEqual([
      'A/keep.bin',
      'D/candidate.dat',
    ]);
    expect(result.protectedSkips.map((item) => item.candidate.displayPath)).toEqual([
      'C/protected.raw',
    ]);
    expect(result.protectedSkips[0].protectedReason).toContain('受保护扩展名');
  });

  it('候选最小字节数与路径保护片段同时生效', () => {
    const customRules: RetentionRules = {
      strategy: 'shortest-path',
      protectedExtensions: '',
      protectedPathFragments: '客户交付',
      minimumCandidateBytes: 60,
    };
    const result = buildAuditResult(
      [
        record('A/a.bin', 'same', { size: 100 }),
        record('B/客户交付/b.bin', 'same', { size: 100 }),
        record('C/tiny.bin', 'same', { size: 20 }),
      ],
      customRules,
    );

    expect(result.candidates).toHaveLength(0);
    expect(result.protectedSkips.map((item) => item.candidate.displayPath)).toEqual([
      'B/客户交付/b.bin',
      'C/tiny.bin',
    ]);
  });
});
