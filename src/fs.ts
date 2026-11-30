import type { DirectoryRoot, FileRecord } from './types';

export interface EnumeratedFile {
  rootKey: string;
  rootName: string;
  relativePath: string;
  displayPath: string;
  name: string;
  handle: FileSystemFileHandle;
}

const encoder = new TextEncoder();

export function canUseDirectoryPicker(): boolean {
  return typeof window.showDirectoryPicker === 'function';
}

function normalizeSegment(value: string): string {
  return value.normalize('NFC').replaceAll('/', '∕').replaceAll('\\', '＼').trim();
}

function shortDigest(bytes: Uint8Array): string {
  return Array.from(bytes.slice(0, 6), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function digestText(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return shortDigest(new Uint8Array(digest));
}

async function rootFingerprint(handle: FileSystemDirectoryHandle): Promise<string> {
  const description: string[] = [];
  try {
    for await (const entry of handle.values()) {
      if (entry.kind === 'file') {
        try {
          const file = await (entry as FileSystemFileHandle).getFile();
          description.push(`f:${entry.name}:${file.size}:${file.lastModified}`);
        } catch {
          description.push(`f:${entry.name}:unreadable`);
        }
      } else {
        description.push(`d:${entry.name}`);
      }
    }
  } catch {
    description.push('unreadable-root');
  }
  description.sort();
  return digestText(`${handle.name}\n${description.join('\n')}`);
}

async function deepRootFingerprint(handle: FileSystemDirectoryHandle): Promise<string> {
  const description: string[] = [];
  async function walk(
    directory: FileSystemDirectoryHandle,
    prefix: string,
  ): Promise<void> {
    const entries: Array<FileSystemDirectoryHandle | FileSystemFileHandle> = [];
    for await (const entry of directory.values()) entries.push(entry);
    entries.sort((left, right) => left.name.localeCompare(right.name, 'zh-CN'));
    for (const entry of entries) {
      const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.kind === 'directory') {
        description.push(`d:${relativePath}`);
        await walk(entry, relativePath);
      } else {
        try {
          const file = await entry.getFile();
          description.push(`f:${relativePath}:${file.size}:${file.lastModified}`);
        } catch {
          description.push(`f:${relativePath}:unreadable`);
        }
      }
    }
  }
  await walk(handle, '');
  return digestText(`${handle.name}\n${description.join('\n')}`);
}

async function handlesAreSame(
  left: FileSystemDirectoryHandle,
  right: FileSystemDirectoryHandle,
): Promise<boolean> {
  try {
    return await left.isSameEntry(right);
  } catch {
    return false;
  }
}

export async function createDirectoryRoots(
  handles: FileSystemDirectoryHandle[],
): Promise<DirectoryRoot[]> {
  const candidates: Array<DirectoryRoot & { fingerprint: string }> = [];

  for (const handle of handles) {
    const duplicate = await Promise.all(
      candidates.map((candidate) => handlesAreSame(candidate.handle, handle)),
    );
    if (duplicate.some(Boolean)) continue;
    const fingerprint = await rootFingerprint(handle);
    candidates.push({
      key: `root-${fingerprint}`,
      name: normalizeSegment(handle.name),
      label: normalizeSegment(handle.name),
      handle,
      fingerprint,
    });
  }

  candidates.sort(
    (left, right) =>
      left.fingerprint.localeCompare(right.fingerprint) ||
      left.name.localeCompare(right.name, 'zh-CN'),
  );

  const shallowKeys = new Map<string, typeof candidates>();
  for (const root of candidates) {
    const group = shallowKeys.get(root.key);
    if (group) group.push(root);
    else shallowKeys.set(root.key, [root]);
  }
  for (const group of shallowKeys.values()) {
    if (group.length < 2) continue;
    await Promise.all(
      group.map(async (root) => {
        root.key = `root-${await deepRootFingerprint(root.handle)}`;
      }),
    );
  }
  candidates.sort((left, right) => left.key.localeCompare(right.key));

  const keyCounts = new Map<string, number>();
  for (const root of candidates) {
    const count = (keyCounts.get(root.key) ?? 0) + 1;
    keyCounts.set(root.key, count);
    if (count > 1) {
      root.key = `${root.key}-${count}`;
      root.label = `${root.name} · ${count}`;
    }
  }

  return candidates.map(({ fingerprint: _fingerprint, ...root }) => root);
}

export function makeFileKey(sessionId: string, rootKey: string, relativePath: string): string {
  return JSON.stringify([sessionId, rootKey, relativePath]);
}

export function isRecordForFile(record: FileRecord, file: File): boolean {
  return record.size === file.size && record.lastModified === file.lastModified;
}

function joinPath(parent: string, name: string): string {
  return parent ? `${parent}/${name}` : name;
}

export async function enumerateDirectory(
  roots: DirectoryRoot[],
  onDirectory?: (count: number) => void,
): Promise<EnumeratedFile[]> {
  const files: EnumeratedFile[] = [];
  let directoryCount = 0;
  const sortedRoots = [...roots].sort((left, right) => left.key.localeCompare(right.key));

  async function walk(
    directory: FileSystemDirectoryHandle,
    root: DirectoryRoot,
    prefix: string,
  ): Promise<void> {
    directoryCount += 1;
    if (directoryCount % 25 === 0) onDirectory?.(directoryCount);
    const entries: Array<FileSystemDirectoryHandle | FileSystemFileHandle> = [];
    for await (const entry of directory.values()) entries.push(entry);
    entries.sort((left, right) => left.name.localeCompare(right.name, 'zh-CN'));

    for (const entry of entries) {
      const relativePath = joinPath(prefix, normalizeSegment(entry.name));
      if (entry.kind === 'directory') {
        await walk(entry, root, relativePath);
        continue;
      }
      files.push({
        rootKey: root.key,
        rootName: root.name,
        relativePath,
        displayPath: `${root.label}/${relativePath}`,
        name: normalizeSegment(entry.name),
        handle: entry,
      });
    }
  }

  for (const root of sortedRoots) await walk(root.handle, root, '');
  onDirectory?.(directoryCount);

  return files.sort(
    (left, right) =>
      left.displayPath.localeCompare(right.displayPath, 'zh-CN') ||
      left.rootKey.localeCompare(right.rootKey) ||
      left.relativePath.localeCompare(right.relativePath, 'zh-CN'),
  );
}

export async function ensureReadPermission(handle: FileSystemDirectoryHandle): Promise<boolean> {
  if (!handle.queryPermission || !handle.requestPermission) return true;
  const descriptor: FileSystemHandlePermissionDescriptor = { mode: 'read' };
  if ((await handle.queryPermission(descriptor)) === 'granted') return true;
  return (await handle.requestPermission(descriptor)) === 'granted';
}
