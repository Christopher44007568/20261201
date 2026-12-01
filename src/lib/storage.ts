import type { ColumnRule, Dataset, SavedSnapshot } from "../types";
import { validateDataset } from "./validator";

const SNAPSHOT_KEY = "grid-schema-sandbox.snapshot.v1";

export function makeSnapshot(dataset: Dataset, rules: ColumnRule[]): SavedSnapshot {
  const result = validateDataset(dataset, rules);
  return {
    version: 1,
    datasetId: dataset.id,
    dataset,
    rules,
    savedAt: new Date().toISOString(),
    fingerprint: result.fingerprint,
    errorCount: result.errorCount,
  };
}

export function readSnapshot(): SavedSnapshot | null {
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedSnapshot;
    if (parsed.version !== 1 || !parsed.dataset || !Array.isArray(parsed.rules)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeSnapshot(snapshot: SavedSnapshot): void {
  localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot));
}

export function clearSnapshot(): void {
  localStorage.removeItem(SNAPSHOT_KEY);
}

export function formatTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}
