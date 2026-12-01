import {
  childPointer,
  displayPath,
  isObject,
  resolvePointer
} from './json-tree';
import { serializeJson, utf8ByteLength } from './json-serialize';
import type {
  ArrayChange,
  ArraySummary,
  JsonValue,
  ReferenceStatus,
  ReferenceSummary,
  Rules,
  TrimResult
} from './types';

type JsonObject = Record<string, JsonValue>;
type Container = JsonObject | JsonValue[];

interface TrimOptions {
  maskValue?: string;
}

interface ScanStats {
  arrays: number;
  items: number;
  references: number;
}

interface ObjectJob {
  kind: 'object';
  source: JsonObject;
  target: JsonObject;
  sourcePointer: string;
  rulePointer: string;
  childInherited: 'keep' | 'drop';
}

interface ArrayJob {
  kind: 'array';
  source: JsonValue[];
  target: JsonValue[];
  sourcePointer: string;
  rulePointer: string;
  childInherited: 'keep' | 'drop';
}

type Job = ObjectJob | ArrayJob;

interface OutputReferences extends ScanStats {
  resolved: number;
  dangling: number;
  cycles: number;
}

const REF_KEY = '$ref';

function isReference(value: unknown): value is { $ref: string } {
  return isObject(value) && typeof value[REF_KEY] === 'string';
}

function parentPointer(pointer: string): string | null {
  if (!pointer) return null;
  const slash = pointer.lastIndexOf('/');
  return slash <= 0 ? '' : pointer.slice(0, slash);
}

function findPreservedBranches(rules: Rules): Set<string> {
  const branches = new Set<string>();
  for (const [pointer, mode] of Object.entries(rules)) {
    if (mode === 'drop') continue;
    let cursor = parentPointer(pointer);
    while (cursor !== null) {
      branches.add(cursor);
      cursor = parentPointer(cursor);
    }
  }
  return branches;
}

function scanSource(root: unknown): ScanStats {
  const stats: ScanStats = { arrays: 0, items: 0, references: 0 };
  const seen = new WeakSet<object>();
  const stack = [root];
  while (stack.length > 0) {
    const value = stack.pop();
    if (isReference(value)) {
      stats.references += 1;
      continue;
    }
    if (Array.isArray(value)) {
      stats.arrays += 1;
      stats.items += value.length;
      for (let index = value.length - 1; index >= 0; index -= 1) {
        stack.push(value[index]);
      }
      continue;
    }
    if (isObject(value)) {
      if (seen.has(value)) {
        stats.references += 1;
        continue;
      }
      seen.add(value);
      const values = Object.values(value);
      for (let index = values.length - 1; index >= 0; index -= 1) {
        stack.push(values[index]);
      }
    }
  }
  return stats;
}

function scanOutput(root: unknown): OutputReferences {
  const stats: OutputReferences = {
    arrays: 0,
    items: 0,
    references: 0,
    resolved: 0,
    dangling: 0,
    cycles: 0
  };
  const stack = [root];
  while (stack.length > 0) {
    const value = stack.pop();
    if (isReference(value)) {
      stats.references += 1;
      const status = referenceStatus(root, value[REF_KEY]);
      if (status === 'resolved') stats.resolved += 1;
      else if (status === 'cycle') stats.cycles += 1;
      else stats.dangling += 1;
      continue;
    }
    if (Array.isArray(value)) {
      stats.arrays += 1;
      stats.items += value.length;
      for (let index = value.length - 1; index >= 0; index -= 1) {
        stack.push(value[index]);
      }
      continue;
    }
    if (isObject(value)) {
      const values = Object.values(value);
      for (let index = values.length - 1; index >= 0; index -= 1) {
        stack.push(values[index]);
      }
    }
  }
  return stats;
}

function referenceStatus(root: unknown, target: string): ReferenceStatus | 'dangling' {
  const visited = new Set<string>();
  let cursor = target;
  for (let hops = 0; hops < 48; hops += 1) {
    if (visited.has(cursor)) return 'cycle';
    visited.add(cursor);
    const resolved = resolvePointer(root, cursor);
    if (resolved === undefined) return 'dangling';
    if (!isReference(resolved)) return 'resolved';
    cursor = resolved[REF_KEY];
  }
  return 'dangling';
}

function setContainerValue(
  target: Container,
  key: string | number,
  value: JsonValue
): void {
  if (Array.isArray(target)) {
    target[Number(key)] = value;
  } else {
    target[String(key)] = value;
  }
}

export function applyTrimRules(
  root: JsonValue,
  rules: Rules,
  options: TrimOptions = {}
): TrimResult {
  const maskValue = options.maskValue ?? '••••••';
  const sourceStats = scanSource(root);
  const preservedBranches = findPreservedBranches(rules);
  const seenObjects = new WeakMap<object, string>();
  const arrayChanges = new Map<string, ArrayChange>();
  const jobs: Job[] = [];
  let droppedFields = 0;
  let maskedFields = 0;
  let addedShared = 0;

  const makeArrayChange = (rulePointer: string): ArrayChange => {
    let change = arrayChanges.get(rulePointer);
    if (!change) {
      change = {
        pointer: rulePointer,
        displayPath: displayPath(rulePointer),
        before: 0,
        after: 0,
        removedItems: 0
      };
      arrayChanges.set(rulePointer, change);
    }
    return change;
  };

  const addValue = (
    source: unknown,
    target: Container,
    key: string | number,
    sourcePointer: string,
    rulePointer: string,
    inheritedMode: 'keep' | 'drop'
  ): void => {
    const explicitMode = rules[rulePointer];
    const mode = explicitMode ?? inheritedMode;
    const isDropShell =
      mode === 'drop' &&
      (Array.isArray(source) || isObject(source)) &&
      preservedBranches.has(rulePointer);
    if (mode === 'drop') {
      if (!isDropShell) {
        droppedFields += 1;
        return;
      }
    }
    if (mode === 'mask') {
      setContainerValue(target, key, maskValue);
      maskedFields += 1;
      return;
    }
    if (isReference(source)) {
      setContainerValue(target, key, { [REF_KEY]: source[REF_KEY] });
      return;
    }
    if (source !== null && typeof source === 'object') {
      const firstPointer = seenObjects.get(source);
      if (firstPointer !== undefined) {
        setContainerValue(target, key, { [REF_KEY]: `#${firstPointer}` });
        addedShared += 1;
        return;
      }

      if (Array.isArray(source)) {
        const next: JsonValue[] = [];
        seenObjects.set(source, sourcePointer);
        setContainerValue(target, key, next);
        jobs.push({
          kind: 'array',
          source,
          target: next,
          sourcePointer,
          rulePointer,
          childInherited: mode === 'drop' ? 'drop' : 'keep'
        });
        return;
      }

      const next: JsonObject = {};
      seenObjects.set(source, sourcePointer);
      setContainerValue(target, key, next);
      jobs.push({
        kind: 'object',
        source: source as JsonObject,
        target: next,
        sourcePointer,
        rulePointer,
        childInherited: mode === 'drop' ? 'drop' : 'keep'
      });
      return;
    }

    setContainerValue(target, key, source as JsonValue);
  };

  let outputRoot: JsonValue;
  if (isReference(root)) {
    outputRoot = { [REF_KEY]: root[REF_KEY] };
  } else if (Array.isArray(root)) {
    const next: JsonValue[] = [];
    seenObjects.set(root, '');
    jobs.push({
      kind: 'array',
      source: root,
      target: next,
      sourcePointer: '',
      rulePointer: '',
      childInherited: 'keep'
    });
    outputRoot = next;
  } else if (isObject(root)) {
    const next: JsonObject = {};
    seenObjects.set(root, '');
    jobs.push({
      kind: 'object',
      source: root,
      target: next,
      sourcePointer: '',
      rulePointer: '',
      childInherited: 'keep'
    });
    outputRoot = next;
  } else {
    outputRoot = root;
  }

  while (jobs.length > 0) {
    const job = jobs.pop()!;

    if (job.kind === 'array') {
      const { source, target, sourcePointer, rulePointer, childInherited } = job;
      const change = makeArrayChange(rulePointer);
      change.before += source.length;
      for (let index = 0; index < source.length; index += 1) {
        addValue(
          source[index],
          target,
          target.length,
          childPointer(sourcePointer, String(index)),
          childPointer(rulePointer, '*'),
          childInherited
        );
      }
      change.after += target.length;
      continue;
    }

    const { source, target, sourcePointer, rulePointer, childInherited } = job;
    for (const key of Object.keys(source)) {
      addValue(
        source[key],
        target,
        key,
        childPointer(sourcePointer, key),
        childPointer(rulePointer, key),
        childInherited
      );
    }
  }

  for (const change of arrayChanges.values()) {
    change.removedItems = Math.max(0, change.before - change.after);
  }

  const outputScan = scanOutput(outputRoot);
  const arrays: ArraySummary = {
    sourceArrays: sourceStats.arrays,
    outputArrays: outputScan.arrays,
    sourceItems: sourceStats.items,
    outputItems: outputScan.items,
    removedArrays: Math.max(0, sourceStats.arrays - outputScan.arrays),
    changes: [...arrayChanges.values()]
      .filter((change) => change.after !== change.before)
      .sort((a, b) => b.removedItems - a.removedItems)
  };
  const references: ReferenceSummary = {
    source: sourceStats.references,
    output: outputScan.references,
    resolved: outputScan.resolved,
    dangling: outputScan.dangling,
    cycles: outputScan.cycles,
    removed: Math.max(0, sourceStats.references + addedShared - outputScan.references),
    addedShared
  };

  const compact = serializeJson(outputRoot);
  const preview = serializeJson(outputRoot, { indent: 2, maxChars: 120_000 });
  return {
    value: outputRoot,
    droppedFields,
    maskedFields,
    arrays,
    references,
    outputText: compact.text,
    outputBytes: utf8ByteLength(compact.text),
    outputPreview: preview.text,
    previewTruncated: preview.truncated
  };
}
