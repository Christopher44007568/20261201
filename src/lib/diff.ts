export type DiffPartType = "same" | "added" | "removed";

export interface DiffPart {
  value: string;
  type: DiffPartType;
}

export type LineDiffType = "same" | "added" | "removed";

export interface LineDiff {
  type: LineDiffType;
  value: string;
  beforeLine?: number;
  afterLine?: number;
}

interface Token {
  value: string;
}

function tokenize(value: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter("zh", { granularity: "word" });
    return [...segmenter.segment(value)].map((segment) => segment.segment);
  }
  return value.match(/\s+|[\p{L}\p{N}]+|[^\s]/gu) ?? [];
}

function buildTable<T>(
  before: T[],
  after: T[],
  equals: (left: T, right: T) => boolean,
): number[][] {
  const table = Array.from({ length: before.length + 1 }, () =>
    Array<number>(after.length + 1).fill(0),
  );
  for (let left = before.length - 1; left >= 0; left -= 1) {
    for (let right = after.length - 1; right >= 0; right -= 1) {
      table[left][right] = equals(before[left], after[right])
        ? table[left + 1][right + 1] + 1
        : Math.max(table[left + 1][right], table[left][right + 1]);
    }
  }
  return table;
}

function appendPart(parts: DiffPart[], value: string, type: DiffPartType): void {
  if (!value) return;
  const last = parts.at(-1);
  if (last?.type === type) {
    last.value += value;
  } else {
    parts.push({ value, type });
  }
}

export function diffText(before: string, after: string): DiffPart[] {
  const left = tokenize(before);
  const right = tokenize(after);
  const table = buildTable(left, right, (a, b) => a === b);
  const parts: DiffPart[] = [];
  let leftIndex = 0;
  let rightIndex = 0;

  while (leftIndex < left.length && rightIndex < right.length) {
    if (left[leftIndex] === right[rightIndex]) {
      appendPart(parts, right[rightIndex], "same");
      leftIndex += 1;
      rightIndex += 1;
    } else if (
      table[leftIndex + 1][rightIndex] >= table[leftIndex][rightIndex + 1]
    ) {
      appendPart(parts, left[leftIndex], "removed");
      leftIndex += 1;
    } else {
      appendPart(parts, right[rightIndex], "added");
      rightIndex += 1;
    }
  }

  while (leftIndex < left.length) {
    appendPart(parts, left[leftIndex], "removed");
    leftIndex += 1;
  }
  while (rightIndex < right.length) {
    appendPart(parts, right[rightIndex], "added");
    rightIndex += 1;
  }

  return parts;
}

export function diffLineOperations(before: string, after: string): LineDiff[] {
  const left = before.split("\n");
  const right = after.split("\n");
  const table = buildTable(left, right, (a, b) => a === b);
  const operations: LineDiff[] = [];
  let leftIndex = 0;
  let rightIndex = 0;

  while (leftIndex < left.length && rightIndex < right.length) {
    if (left[leftIndex] === right[rightIndex]) {
      operations.push({
        type: "same",
        value: right[rightIndex],
        beforeLine: leftIndex + 1,
        afterLine: rightIndex + 1,
      });
      leftIndex += 1;
      rightIndex += 1;
    } else if (
      table[leftIndex + 1][rightIndex] >= table[leftIndex][rightIndex + 1]
    ) {
      operations.push({
        type: "removed",
        value: left[leftIndex],
        beforeLine: leftIndex + 1,
      });
      leftIndex += 1;
    } else {
      operations.push({
        type: "added",
        value: right[rightIndex],
        afterLine: rightIndex + 1,
      });
      rightIndex += 1;
    }
  }

  while (leftIndex < left.length) {
    operations.push({
      type: "removed",
      value: left[leftIndex],
      beforeLine: leftIndex + 1,
    });
    leftIndex += 1;
  }
  while (rightIndex < right.length) {
    operations.push({
      type: "added",
      value: right[rightIndex],
      afterLine: rightIndex + 1,
    });
    rightIndex += 1;
  }

  return operations;
}

export function countCodeChanges(before: string, after: string): {
  additions: number;
  deletions: number;
} {
  const operations = diffLineOperations(before, after);
  return {
    additions: operations.filter((operation) => operation.type === "added")
      .length,
    deletions: operations.filter((operation) => operation.type === "removed")
      .length,
  };
}

export function changedLineNumbers(
  baseline: string,
  target: string,
): Set<number> {
  const operations = diffLineOperations(baseline, target);
  return new Set(
    operations.flatMap((operation) =>
      operation.type === "added" && operation.afterLine
        ? [operation.afterLine]
        : [],
    ),
  );
}
