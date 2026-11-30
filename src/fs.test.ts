import { describe, expect, it } from 'vitest';
import { createDirectoryRoots, enumerateDirectory } from './fs';

function fileHandle(name: string, content: string, lastModified: number) {
  return {
    kind: 'file' as const,
    name,
    async getFile() {
      return new File([content], name, { lastModified });
    },
  };
}

function directoryHandle(
  name: string,
  entries: Array<ReturnType<typeof fileHandle>>,
) {
  return {
    kind: 'directory' as const,
    name,
    async *values() {
      for (const entry of entries) yield entry;
    },
    async isSameEntry(other: unknown) {
      return other === this;
    },
  };
}

describe('directory catalog', () => {
  it('目录选择顺序不影响稳定根键与枚举顺序', async () => {
    const alpha = directoryHandle('alpha', [
      fileHandle('z.txt', 'z', 10),
      fileHandle('a.txt', 'a', 20),
    ]);
    const beta = directoryHandle('beta', [
      fileHandle('m.txt', 'm', 30),
    ]);
    const first = await createDirectoryRoots([
      alpha as unknown as FileSystemDirectoryHandle,
      beta as unknown as FileSystemDirectoryHandle,
    ]);
    const second = await createDirectoryRoots([
      beta as unknown as FileSystemDirectoryHandle,
      alpha as unknown as FileSystemDirectoryHandle,
    ]);

    expect(first.map(({ key, label }) => ({ key, label }))).toEqual(
      second.map(({ key, label }) => ({ key, label })),
    );
    const firstFiles = await enumerateDirectory(first);
    const secondFiles = await enumerateDirectory(second);
    expect(firstFiles.map((file) => file.displayPath)).toEqual([
      'alpha/a.txt',
      'alpha/z.txt',
      'beta/m.txt',
    ]);
    expect(secondFiles.map((file) => file.displayPath)).toEqual(
      firstFiles.map((file) => file.displayPath),
    );
  });

  it('重复选择同一目录时只保留一个根', async () => {
    const alpha = directoryHandle('alpha', [fileHandle('a.txt', 'a', 20)]);
    const roots = await createDirectoryRoots([
      alpha as unknown as FileSystemDirectoryHandle,
      alpha as unknown as FileSystemDirectoryHandle,
    ]);
    expect(roots).toHaveLength(1);
  });
});
