import type {
  JsonValue,
  NodeKind,
  PathNode,
  ReferenceInfo,
  ReferenceStatus,
  TreeResult
} from './types';

type JsonObject = Record<string, JsonValue>;

interface Frame {
  value: unknown;
  node: PathNode;
  sourcePointer: string;
  rulePointer: string;
  depth: number;
}

const MAX_SCAN_VALUES = 180_000;
const MAX_TREE_DEPTH = 2_400;
const REF_KEY = '$ref';

export function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function escapePointerToken(token: string): string {
  return token.replace(/~/g, '~0').replace(/\//g, '~1');
}

export function childPointer(pointer: string, token: string): string {
  return `${pointer}/${escapePointerToken(token)}`;
}

export function displayPath(pointer: string): string {
  if (!pointer) return '$';
  let result = '$';
  for (const raw of pointer.slice(1).split('/')) {
    const token = raw.replace(/~1/g, '/').replace(/~0/g, '~');
    if (token === '*') {
      result += '[]';
    } else if (/^[A-Za-z_$][\w$]*$/.test(token)) {
      result += `.${token}`;
    } else {
      result += `[${JSON.stringify(token)}]`;
    }
  }
  return result;
}

export function pointerTokens(pointer: string): string[] {
  if (!pointer) return [];
  return pointer
    .slice(1)
    .split('/')
    .map((token) => token.replace(/~1/g, '/').replace(/~0/g, '~'));
}

export function resolvePointer(root: unknown, reference: string): unknown {
  if (reference === '#') return root;
  if (!reference.startsWith('#/')) return undefined;
  let current = root;
  for (const token of pointerTokens(reference.slice(1))) {
    if (Array.isArray(current)) {
      const index = Number(token);
      if (!Number.isInteger(index) || index < 0 || index >= current.length) return undefined;
      current = current[index];
    } else if (isObject(current)) {
      if (!Object.prototype.hasOwnProperty.call(current, token)) return undefined;
      current = current[token];
    } else {
      return undefined;
    }
  }
  return current;
}

function isReferenceObject(value: unknown): value is { $ref: string } {
  return isObject(value) && typeof value[REF_KEY] === 'string';
}

function valueType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function kindForValue(value: unknown, isArrayItem: boolean): NodeKind {
  if (isReferenceObject(value)) return 'reference';
  if (Array.isArray(value)) return 'array';
  if (isObject(value)) return isArrayItem ? 'arrayItem' : 'object';
  return 'value';
}

function previewValue(value: unknown): string {
  if (isReferenceObject(value)) return `→ ${value[REF_KEY]}`;
  if (Array.isArray(value)) return `[ ${value.length} 项 ]`;
  if (isObject(value)) return `{ ${Object.keys(value).length} 字段 }`;
  if (typeof value === 'string') {
    const text = JSON.stringify(value);
    return text.length > 54 ? `${text.slice(0, 50)}…"` : text;
  }
  if (value === undefined) return 'undefined';
  return String(value);
}

function referenceStatus(
  root: unknown,
  target: string,
  sourcePointer: string
): ReferenceStatus {
  const resolved = resolvePointer(root, target);
  if (resolved === undefined) return 'dangling';

  const source = sourcePointer || '/';
  const normalizedTarget = target === '#' ? '/' : target.slice(1);
  if (
    normalizedTarget === source ||
    source.startsWith(`${normalizedTarget}/`) ||
    normalizedTarget === '/'
  ) {
    return 'cycle';
  }

  const visited = new Set<string>();
  let cursorPointer = target;
  let cursor: unknown = resolved;
  for (let hops = 0; hops < 24; hops += 1) {
    if (visited.has(cursorPointer)) return 'cycle';
    visited.add(cursorPointer);
    if (!isReferenceObject(cursor)) break;
    const next = cursor[REF_KEY];
    if (next === target || visited.has(next)) return 'cycle';
    const nextValue = resolvePointer(root, next);
    if (nextValue === undefined) return 'dangling';
    cursorPointer = next;
    cursor = nextValue;
  }
  return 'resolved';
}

function makeNode(
  pointer: string,
  parentPointer: string | null,
  label: string,
  depth: number,
  isArrayItem: boolean,
  value: unknown
): PathNode {
  return {
    pointer,
    parentPointer,
    displayPath: displayPath(pointer),
    label,
    kind: kindForValue(value, isArrayItem),
    valueType: valueType(value),
    depth,
    occurrences: 0,
    childKeys: 0,
    arrayTotal: 0,
    arrayMin: Number.POSITIVE_INFINITY,
    arrayMax: 0,
    valuePreview: previewValue(value),
    searchText: '',
    children: []
  };
}

function stampNode(node: PathNode, value: unknown): void {
  node.occurrences += 1;
  const nextType = valueType(value);
  if (node.occurrences === 1) {
    node.valueType = nextType;
    node.kind = kindForValue(value, node.label === '[]');
  } else if (node.valueType !== nextType && node.kind !== 'arrayItem') {
    node.valueType = 'mixed';
    node.kind = 'mixed';
  }
  node.valuePreview = previewValue(value);

  if (Array.isArray(value)) {
    node.arrayTotal += value.length;
    node.arrayMin = Math.min(node.arrayMin, value.length);
    node.arrayMax = Math.max(node.arrayMax, value.length);
  }
}

function refreshSearchText(node: PathNode): void {
  const ref = node.reference;
  node.searchText = [
    node.displayPath,
    node.label,
    node.valueType,
    node.valuePreview,
    ref?.status ?? '',
    ref?.target ?? ''
  ]
    .join(' ')
    .toLowerCase();
}

export function buildPathTree(root: JsonValue): TreeResult {
  const rootNode = makeNode('', null, '$', 0, false, root);
  rootNode.kind = 'root';
  const nodes = new Map<string, PathNode>([['', rootNode]]);
  const index: PathNode[] = [rootNode];
  const references: ReferenceInfo[] = [];
  const seenObjects = new WeakMap<object, string>();
  const stack: Frame[] = [
    { value: root, node: rootNode, sourcePointer: '', rulePointer: '', depth: 0 }
  ];
  let scannedValues = 0;
  let maxDepth = 0;
  let truncated = false;

  const ensureChild = (parent: PathNode, token: string, value: unknown, depth: number) => {
    const pointer = childPointer(parent.pointer, token);
    let node = nodes.get(pointer);
    if (!node) {
      node = makeNode(
        pointer,
        parent.pointer,
        token === '*' ? '[]' : token,
        depth,
        token === '*',
        value
      );
      parent.children.push(node);
      nodes.set(pointer, node);
      index.push(node);
    }
    return node;
  };

  while (stack.length > 0) {
    const frame = stack.pop()!;
    const { value, node, sourcePointer, rulePointer, depth } = frame;
    scannedValues += 1;
    maxDepth = Math.max(maxDepth, depth);
    if (scannedValues > MAX_SCAN_VALUES) {
      truncated = true;
      break;
    }
    if (depth > MAX_TREE_DEPTH) {
      truncated = true;
      node.kind = 'mixed';
      node.valuePreview = '达到深度上限';
      continue;
    }

    stampNode(node, value);
    node.childKeys = isObject(value) ? Object.keys(value).length : node.childKeys;

    if (isReferenceObject(value)) {
      const target = value[REF_KEY];
      const status = referenceStatus(root, target, sourcePointer);
      node.kind = 'reference';
      node.reference = {
        pointer: rulePointer,
        displayPath: displayPath(rulePointer),
        target,
        status
      };
      references.push(node.reference);
      node.valuePreview = `→ ${target}`;
      continue;
    }

    if (typeof value === 'object' && value !== null) {
      const firstPointer = seenObjects.get(value);
      if (firstPointer !== undefined) {
        const isAncestor =
          sourcePointer === firstPointer ||
          sourcePointer.startsWith(`${firstPointer}/`) ||
          firstPointer === '';
        const status: ReferenceStatus = isAncestor ? 'cycle' : 'shared';
        node.kind = 'reference';
        node.reference = {
          pointer: rulePointer,
          displayPath: displayPath(rulePointer),
          target: `#${firstPointer}`,
          status
        };
        references.push(node.reference);
        node.valuePreview = `↺ #${firstPointer || '/'}`;
        continue;
      }
      seenObjects.set(value, sourcePointer);
    }

    if (Array.isArray(value)) {
      if (value.length === 0) continue;
      const itemNode = ensureChild(node, '*', value[0], depth + 1);
      for (let i = 0; i < value.length; i += 1) {
        stack.push({
          value: value[i],
          node: itemNode,
          sourcePointer: childPointer(sourcePointer, String(i)),
          rulePointer: childPointer(rulePointer, '*'),
          depth: depth + 1
        });
      }
    } else if (isObject(value)) {
      for (const [key, childValue] of Object.entries(value)) {
        const child = ensureChild(node, key, childValue, depth + 1);
        stack.push({
          value: childValue,
          node: child,
          sourcePointer: childPointer(sourcePointer, key),
          rulePointer: childPointer(rulePointer, key),
          depth: depth + 1
        });
      }
    }
  }

  for (const node of index) refreshSearchText(node);

  return {
    root: rootNode,
    index,
    references,
    truncated,
    maxDepth,
    scannedValues
  };
}

export function flattenTree(
  root: PathNode,
  expanded: Set<string>,
  query = '',
  showRulesOnly = false,
  rules: Record<string, string> = {}
): PathNode[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized && !showRulesOnly) {
    const result: PathNode[] = [];
    const stack: PathNode[] = [root];
    while (stack.length > 0) {
      const node = stack.pop()!;
      result.push(node);
      if (expanded.has(node.pointer)) {
        for (let i = node.children.length - 1; i >= 0; i -= 1) {
          stack.push(node.children[i]);
        }
      }
    }
    return result;
  }

  const parentByPointer = new Map<string, PathNode>();
  const allNodes: PathNode[] = [];
  const stack: PathNode[] = [root];
  while (stack.length > 0) {
    const node = stack.pop()!;
    allNodes.push(node);
    for (let index = node.children.length - 1; index >= 0; index -= 1) {
      const child = node.children[index];
      parentByPointer.set(child.pointer, node);
      stack.push(child);
    }
  }

  const included = new Set<string>(['']);
  for (const candidate of allNodes) {
    const matchesQuery = !normalized || candidate.searchText.includes(normalized);
    const matchesRule = !showRulesOnly || Boolean(rules[candidate.pointer]);
    if (matchesQuery && matchesRule) {
      let cursor: PathNode | undefined = candidate;
      let ancestorDepth = 0;
      while (cursor && ancestorDepth <= 8) {
        included.add(cursor.pointer);
        cursor = parentByPointer.get(cursor.pointer);
        ancestorDepth += 1;
      }
    }
  }

  return allNodes.filter((node) => included.has(node.pointer));
}

export function countTreeNodes(root: PathNode): number {
  let count = 0;
  const stack = [root];
  while (stack.length > 0) {
    const node = stack.pop()!;
    count += 1;
    for (const child of node.children) stack.push(child);
  }
  return count;
}
