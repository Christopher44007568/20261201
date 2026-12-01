import type { ArchiveDirectory, ArchiveFile, TreeNode } from './types.js';

export function buildArchiveTree(
  archiveName: string,
  files: ArchiveFile[],
  directories: ArchiveDirectory[],
): TreeNode {
  const root: TreeNode = {
    path: '',
    name: archiveName,
    kind: 'directory',
    size: 0,
    fileCount: 0,
    children: [],
  };
  const nodes = new Map<string, TreeNode>([['', root]]);

  const ensureDirectory = (path: string): TreeNode => {
    const existing = nodes.get(path);
    if (existing) return existing;
    const separator = path.lastIndexOf('/');
    const parentPath = separator < 0 ? '' : path.slice(0, separator);
    const name = separator < 0 ? path : path.slice(separator + 1);
    const parent = ensureDirectory(parentPath);
    const node: TreeNode = {
      path,
      name,
      kind: 'directory',
      size: 0,
      fileCount: 0,
      children: [],
    };
    parent.children.push(node);
    nodes.set(path, node);
    return node;
  };

  for (const directory of [...directories].sort((a, b) => a.depth - b.depth)) {
    ensureDirectory(directory.path);
  }

  for (const file of files) {
    const parent = ensureDirectory(file.directory);
    const node: TreeNode = {
      path: file.path,
      name: file.name,
      kind: 'file',
      size: file.size,
      fileCount: 1,
      children: [],
    };
    parent.children.push(node);
    nodes.set(file.path, node);
  }

  const aggregate = (node: TreeNode): void => {
    if (node.kind === 'file') return;
    node.size = 0;
    node.fileCount = 0;
    for (const child of node.children) {
      aggregate(child);
      node.size += child.size;
      node.fileCount += child.fileCount;
    }
    node.children.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'directory' ? -1 : 1;
      return a.name.localeCompare(b.name, 'zh-CN', { numeric: true, sensitivity: 'base' });
    });
  };

  aggregate(root);
  return root;
}

export function collectTreePaths(node: TreeNode, result = new Set<string>()): Set<string> {
  result.add(node.path);
  for (const child of node.children) collectTreePaths(child, result);
  return result;
}
