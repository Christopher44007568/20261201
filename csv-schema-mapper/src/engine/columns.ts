import type { Row, Table } from './types';

export function assertColumn(table: Table, column: string, label: string): void {
  if (!column.trim()) {
    throw new Error(`${label}不能为空`);
  }
  if (!table.columns.includes(column)) {
    throw new Error(`${label}「${column}」不存在于当前列中`);
  }
}

export function assertUniqueNewColumns(table: Table, targets: string[], label: string): void {
  const seen = new Set<string>();
  for (const target of targets) {
    if (!target.trim()) {
      throw new Error(`${label}不能为空`);
    }
    if (seen.has(target)) {
      throw new Error(`${label}「${target}」重复`);
    }
    seen.add(target);
  }
  for (const target of targets) {
    if (table.columns.includes(target)) {
      throw new Error(`目标列「${target}」已存在`);
    }
  }
}

/** Replace one column name in the ordered column list. */
export function replaceColumn(columns: string[], from: string, to: string): string[] {
  return columns.map((column) => (column === from ? to : column));
}

/** Insert new columns at the position of an anchor column (or at the end). */
export function insertAtAnchor(
  columns: string[],
  anchor: string | undefined,
  inserted: string[],
): string[] {
  if (!anchor || !columns.includes(anchor)) {
    return [...columns, ...inserted];
  }
  const index = columns.indexOf(anchor);
  return [...columns.slice(0, index), ...inserted, ...columns.slice(index + 1)];
}

export function isBlank(value: string | undefined, trim: boolean): boolean {
  if (value === undefined) {
    return true;
  }
  return trim ? value.trim() === '' : value === '';
}

/** Shallow structural equality so unchanged rows can be detected cheaply. */
export function rowsEqual(left: Row, right: Row): boolean {
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) {
    return false;
  }
  return leftKeys.every((key) => right[key] === left[key]);
}

export function cloneRow(row: Row): Row {
  return { ...row };
}
