import type {
  ConcatStep,
  DropEmptyStep,
  EnumStep,
  RenameStep,
  Row,
  SplitStep,
  Table,
} from './types';
import { assertColumn, assertUniqueNewColumns, insertAtAnchor, isBlank, replaceColumn } from './columns';

interface TransformOutput {
  table: Table;
  /** Original row indices whose row object changed (or were dropped). */
  changedIndexes: number[];
}

export function applyRename(input: Table, step: RenameStep): TransformOutput {
  assertColumn(input, step.sourceColumn, '源列');
  if (!step.targetColumn.trim()) {
    throw new Error('目标列名不能为空');
  }
  if (step.sourceColumn !== step.targetColumn && input.columns.includes(step.targetColumn)) {
    throw new Error(`目标列「${step.targetColumn}」已存在`);
  }

  if (step.sourceColumn === step.targetColumn) {
    return { table: input, changedIndexes: [] };
  }

  const columns = replaceColumn(input.columns, step.sourceColumn, step.targetColumn);
  const rows = input.rows.map((row) => {
    const next: Row = {};
    for (const column of columns) {
      next[column] = column === step.targetColumn ? row[step.sourceColumn] : row[column];
    }
    return next;
  });

  // Rename changes every row's keys, so every data row is "affected".
  return { table: { columns, rows }, changedIndexes: input.rows.map((_, index) => index) };
}

export function applySplit(input: Table, step: SplitStep): TransformOutput {
  assertColumn(input, step.sourceColumn, '源列');
  const targets = step.targetColumns.map((column) => column.trim()).filter(Boolean);
  if (targets.length < 2) {
    throw new Error('拆分至少需要两个目标列');
  }
  assertUniqueNewColumns(input, targets, '目标列名');
  if (!step.delimiter) {
    throw new Error('分隔符不能为空');
  }

  const delimiter = step.delimiter;
  const changedIndexes: number[] = [];
  const rows = input.rows.map((row, index) => {
    const value = row[step.sourceColumn] ?? '';
    const parts = splitValue(value, delimiter, targets.length, step.restIntoLast);
    const next: Row = { ...row };
    targets.forEach((target, targetIndex) => {
      next[target] = parts[targetIndex] ?? '';
    });
    if (step.removeSource) {
      delete next[step.sourceColumn];
    }
    if (value !== '' || step.removeSource) {
      changedIndexes.push(index);
    }
    return next;
  });

  const anchor = step.removeSource ? step.sourceColumn : undefined;
  const baseColumns = step.removeSource
    ? input.columns.filter((column) => column !== step.sourceColumn)
    : input.columns;
  const columns = insertAtAnchor(
    baseColumns,
    anchor,
    targets,
  );

  return { table: { columns, rows }, changedIndexes };
}

function splitValue(value: string, delimiter: string, targetCount: number, restIntoLast: boolean): string[] {
  if (value === '') {
    return new Array(targetCount).fill('');
  }
  if (restIntoLast) {
    const result: string[] = [];
    let remaining = value;
    for (let index = 0; index < targetCount - 1; index += 1) {
      const at = remaining.indexOf(delimiter);
      if (at === -1) {
        result.push(remaining);
        remaining = '';
      } else {
        result.push(remaining.slice(0, at));
        remaining = remaining.slice(at + delimiter.length);
      }
    }
    result.push(remaining);
    return result;
  }

  const pieces = value.split(delimiter);
  const result = pieces.slice(0, targetCount);
  while (result.length < targetCount) {
    result.push('');
  }
  return result;
}

export function applyConcat(input: Table, step: ConcatStep): TransformOutput {
  if (step.sourceColumns.length < 2) {
    throw new Error('拼接至少需要两个源列');
  }
  step.sourceColumns.forEach((column) => assertColumn(input, column, '源列'));
  if (!step.targetColumn.trim()) {
    throw new Error('目标列名不能为空');
  }
  if (input.columns.includes(step.targetColumn)) {
    throw new Error(`目标列「${step.targetColumn}」已存在`);
  }

  const changedIndexes: number[] = [];
  const rows = input.rows.map((row, index) => {
    const segments = step.sourceColumns.map((column) => row[column] ?? '');
    const usable = step.skipEmpty ? segments.filter((segment) => segment !== '') : segments;
    const value = usable.join(step.separator);
    const next: Row = { ...row, [step.targetColumn]: value };
    if (step.removeSources) {
      step.sourceColumns.forEach((column) => {
        delete next[column];
      });
    }
    if (value !== '' || step.removeSources) {
      changedIndexes.push(index);
    }
    return next;
  });

  const anchor = step.removeSources ? step.sourceColumns[step.sourceColumns.length - 1] : undefined;
  const baseColumns = step.removeSources
    ? input.columns.filter((column) => !step.sourceColumns.includes(column))
    : input.columns;
  const columns = insertAtAnchor(baseColumns, anchor, [step.targetColumn]);

  return { table: { columns, rows }, changedIndexes };
}

export function applyEnum(input: Table, step: EnumStep): TransformOutput {
  assertColumn(input, step.sourceColumn, '源列');
  if (!step.targetColumn.trim()) {
    throw new Error('目标列名不能为空');
  }
  if (input.columns.includes(step.targetColumn)) {
    throw new Error(`目标列「${step.targetColumn}」已存在`);
  }

  const lookup = buildLookup(step);
  const changedIndexes: number[] = [];
  const rows = input.rows.map((row, index) => {
    const raw = row[step.sourceColumn] ?? '';
    const normalized = normalizeValue(raw, lookup, step);
    const next: Row = { ...row, [step.targetColumn]: normalized };
    if (step.removeSource) {
      delete next[step.sourceColumn];
    }
    if (normalized !== '' || step.removeSource) {
      changedIndexes.push(index);
    }
    return next;
  });

  const anchor = step.removeSource ? step.sourceColumn : undefined;
  const baseColumns = step.removeSource
    ? input.columns.filter((column) => column !== step.sourceColumn)
    : input.columns;
  const columns = insertAtAnchor(baseColumns, anchor, [step.targetColumn]);

  return { table: { columns, rows }, changedIndexes };
}

function buildLookup(step: EnumStep): Map<string, string> {
  const lookup = new Map<string, string>();
  for (const mapping of step.mappings) {
    const key = step.ignoreCase ? mapping.from.trim().toLowerCase() : mapping.from;
    if (mapping.from !== '' && !lookup.has(key)) {
      lookup.set(key, mapping.to);
    }
  }
  return lookup;
}

function normalizeValue(raw: string, lookup: Map<string, string>, step: EnumStep): string {
  const key = step.ignoreCase ? raw.toLowerCase() : raw;
  if (lookup.has(key)) {
    return lookup.get(key) as string;
  }
  return step.fallback === '' ? raw : step.fallback;
}

export function applyDropEmpty(input: Table, step: DropEmptyStep): TransformOutput {
  if (step.columns.length === 0) {
    throw new Error('请至少选择一个用于判空的列');
  }
  step.columns.forEach((column) => assertColumn(input, column, '判空列'));

  const changedIndexes: number[] = [];
  const rows: Row[] = [];
  input.rows.forEach((row, index) => {
    const allBlank = step.columns.every((column) => isBlank(row[column], step.trimWhitespace));
    if (allBlank) {
      changedIndexes.push(index);
    } else {
      rows.push(row);
    }
  });

  return { table: { columns: [...input.columns], rows }, changedIndexes };
}
