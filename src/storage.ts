import { AppState } from "./types.js";

const KEY = "transcript-qc-builder:v1";

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* 存储不可用时静默忽略 */
  }
}

export function loadState(): AppState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AppState;
    if (!Array.isArray(parsed.files) || !Array.isArray(parsed.glossaries)) return null;
    if (!Array.isArray(parsed.forbiddenTokens) || !Array.isArray(parsed.fixes)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearState(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
