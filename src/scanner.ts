import { extensionOf, kindOf, mimeTypeOf } from './file-types.js';
import type {
  ArchiveDirectory,
  ArchiveFile,
  ScanProgress,
} from './types.js';

interface RawFile {
  path: string;
  file: File;
}

export interface ScanOptions {
  signal?: AbortSignal;
  onProgress?: (progress: ScanProgress) => void;
  onFiles?: (files: ArchiveFile[]) => void;
}

export interface ScanOutcome {
  archiveName: string;
  files: ArchiveFile[];
  directories: ArchiveDirectory[];
  limitations: string[];
  durationMs: number;
  emptyDirectoryDetection: boolean;
}

interface HashMessage {
  id: number;
  hash?: string;
  error?: string;
}

let hashMessageId = 0;

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException('扫描已取消', 'AbortError');
}

function depthOf(path: string): number {
  return path ? path.split('/').length : 0;
}

function joinPath(parent: string, name: string): string {
  return parent ? `${parent}/${name}` : name;
}

function digestInMainThread(file: File): Promise<string> {
  return file.arrayBuffer().then(async (buffer) => {
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  });
}

function digestInWorker(worker: Worker, file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const id = ++hashMessageId;
    const cleanup = (): void => {
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
    };
    const onMessage = (event: MessageEvent<HashMessage>): void => {
      if (event.data.id !== id) return;
      cleanup();
      if (event.data.error) reject(new Error(event.data.error));
      else resolve(event.data.hash ?? '');
    };
    const onError = (event: ErrorEvent): void => {
      cleanup();
      reject(new Error(event.message || 'SHA-256 工作线程异常'));
    };
    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);
    worker.postMessage({ id, file });
  });
}

async function runHashPipeline(
  archiveName: string,
  rawFiles: RawFile[],
  directories: ArchiveDirectory[],
  limitations: string[],
  startedAt: number,
  options: ScanOptions,
  emptyDirectoryDetection: boolean,
): Promise<ScanOutcome> {
  const totalBytes = rawFiles.reduce((sum, item) => sum + item.file.size, 0);
  const results = new Array<ArchiveFile>(rawFiles.length);
  let cursor = 0;
  let hashed = 0;
  let lastFlush = performance.now();
  let pending: ArchiveFile[] = [];

  const flush = (force = false): void => {
    if (!options.onFiles) return;
    if (!force && pending.length < 24 && performance.now() - lastFlush < 150) return;
    if (pending.length) options.onFiles(pending);
    pending = [];
    lastFlush = performance.now();
  };

  const hashOne = async (raw: RawFile, index: number, worker?: Worker): Promise<void> => {
    let sha256 = '';
    let hashError: string | undefined;
    try {
      sha256 = worker
        ? await digestInWorker(worker, raw.file)
        : await digestInMainThread(raw.file);
    } catch (workerError) {
      try {
        sha256 = await digestInMainThread(raw.file);
      } catch (fallbackError) {
        const detail = fallbackError instanceof Error ? fallbackError.message : String(fallbackError);
        hashError = `摘要失败：${detail}`;
        limitations.push(`${raw.path} 的 SHA-256 计算失败，已跳过该文件摘要。`);
        if (workerError instanceof Error) {
          limitations.push(`工作线程回退原因：${workerError.message}`);
        }
      }
    }
    const extension = extensionOf(raw.file.name);
    results[index] = {
      id: raw.path,
      path: raw.path,
      name: raw.file.name,
      directory: raw.path.includes('/') ? raw.path.slice(0, raw.path.lastIndexOf('/')) : '',
      extension,
      mimeType: mimeTypeOf(raw.file, extension),
      kind: kindOf(extension),
      size: raw.file.size,
      lastModified: raw.file.lastModified,
      sha256,
      ...(hashError ? { hashError } : {}),
    };
    pending.push(results[index]);
    hashed += 1;
    options.onProgress?.({
      phase: 'hashing',
      discovered: rawFiles.length,
      hashed,
      totalBytes,
      currentPath: raw.path,
    });
    flush();
  };

  const workerLoop = async (worker: Worker): Promise<void> => {
    while (cursor < rawFiles.length) {
      throwIfAborted(options.signal);
      const index = cursor++;
      await hashOne(rawFiles[index], index, worker);
    }
  };

  let workers: Worker[] = [];
  try {
    const count = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
    workers = Array.from(
      { length: count },
      () => new Worker(new URL('./hash.worker.ts', import.meta.url), { type: 'module' }),
    );
  } catch {
    limitations.push('浏览器未启用工作线程，SHA-256 已在主线程完成。');
  }

  try {
    if (workers.length) {
      await Promise.all(workers.map((worker) => workerLoop(worker)));
    } else {
      while (cursor < rawFiles.length) {
        throwIfAborted(options.signal);
        const index = cursor++;
        await hashOne(rawFiles[index], index);
      }
    }
    flush(true);
  } finally {
    for (const worker of workers) worker.terminate();
  }

  return {
    archiveName,
    files: results.filter(Boolean).sort((a, b) =>
      a.path.localeCompare(b.path, 'zh-CN', { numeric: true }),
    ),
    directories,
    limitations,
    durationMs: performance.now() - startedAt,
    emptyDirectoryDetection,
  };
}

export async function scanDirectoryHandle(
  root: FileSystemDirectoryHandle,
  options: ScanOptions = {},
): Promise<ScanOutcome> {
  const startedAt = performance.now();
  const rawFiles: RawFile[] = [];
  const directories: ArchiveDirectory[] = [];
  const limitations: string[] = [];
  let totalBytes = 0;

  const walk = async (handle: FileSystemDirectoryHandle, parentPath: string): Promise<void> => {
    throwIfAborted(options.signal);
    const entries: FileSystemHandle[] = [];
    for await (const entry of handle.values()) entries.push(entry);
    entries.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN', { numeric: true }));

    for (const entry of entries) {
      throwIfAborted(options.signal);
      const name = entry.name;
      const path = joinPath(parentPath, name);
      if (entry.kind === 'directory') {
        directories.push({
          path,
          name,
          depth: depthOf(path),
          fileCount: 0,
          totalBytes: 0,
          isEmpty: false,
        });
        await walk(entry as FileSystemDirectoryHandle, path);
      } else {
        try {
          const file = await (entry as FileSystemFileHandle).getFile();
          rawFiles.push({ path, file });
          totalBytes += file.size;
          options.onProgress?.({
            phase: 'walking',
            discovered: rawFiles.length,
            hashed: 0,
            totalBytes,
            currentPath: path,
          });
        } catch (error) {
          const detail = error instanceof Error ? error.message : String(error);
          limitations.push(`无法读取 ${path}：${detail}`);
        }
      }
    }
  };

  await walk(root, '');
  const directorySizes = new Map<string, { count: number; bytes: number }>();
  const nonEmptyDirectories = new Set<string>();
  for (const file of rawFiles) {
    const parts = file.path.split('/');
    for (let index = 1; index < parts.length; index += 1) {
      const path = parts.slice(0, index).join('/');
      const stat = directorySizes.get(path) ?? { count: 0, bytes: 0 };
      stat.count += 1;
      stat.bytes += file.file.size;
      directorySizes.set(path, stat);
      nonEmptyDirectories.add(path);
    }
  }
  for (const directory of directories) {
    const parts = directory.path.split('/');
    for (let index = 1; index < parts.length; index += 1) {
      nonEmptyDirectories.add(parts.slice(0, index).join('/'));
    }
  }
  for (const directory of directories) {
    const stat = directorySizes.get(directory.path);
    directory.fileCount = stat?.count ?? 0;
    directory.totalBytes = stat?.bytes ?? 0;
    directory.isEmpty = !nonEmptyDirectories.has(directory.path);
  }

  return runHashPipeline(root.name, rawFiles, directories, limitations, startedAt, options, true);
}

export async function scanFileList(
  fileList: FileList | File[],
  options: ScanOptions = {},
): Promise<ScanOutcome> {
  const startedAt = performance.now();
  const allFiles = Array.from(fileList);
  const firstPath = (allFiles[0] as File & { webkitRelativePath?: string })?.webkitRelativePath ?? '';
  const rootName = firstPath.includes('/') ? firstPath.split('/')[0] : '所选档案';
  const rawFiles: RawFile[] = [];
  const directoryStats = new Map<string, { count: number; bytes: number }>();
  let totalBytes = 0;

  for (const file of allFiles) {
    throwIfAborted(options.signal);
    const relative = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
    const path = relative?.startsWith(`${rootName}/`)
      ? relative.slice(rootName.length + 1)
      : file.name;
    rawFiles.push({ path, file });
    totalBytes += file.size;
    const parts = path.split('/');
    for (let index = 1; index < parts.length; index += 1) {
      const directoryPath = parts.slice(0, index).join('/');
      const stat = directoryStats.get(directoryPath) ?? { count: 0, bytes: 0 };
      stat.count += 1;
      stat.bytes += file.size;
      directoryStats.set(directoryPath, stat);
    }
    options.onProgress?.({
      phase: 'walking',
      discovered: rawFiles.length,
      hashed: 0,
      totalBytes,
      currentPath: path,
    });
  }

  const directories: ArchiveDirectory[] = Array.from(directoryStats, ([path, stat]) => {
    const name = path.slice(path.lastIndexOf('/') + 1);
    return {
      path,
      name,
      depth: depthOf(path),
      fileCount: stat.count,
      totalBytes: stat.bytes,
      isEmpty: false,
    };
  }).sort((a, b) => a.path.localeCompare(b.path, 'zh-CN', { numeric: true }));

  const limitations = [
    '当前使用文件选择回退模式，浏览器不会暴露空文件夹，空目录检查可能不完整。',
  ];
  return runHashPipeline(rootName, rawFiles, directories, limitations, startedAt, options, false);
}
