import type { ReviewState } from '../types';

const STORAGE_KEY = 'bilingual-contract-review:v1';

export function saveState(state: ReviewState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage may be unavailable (private mode / quota); the app still works
    // for the current session.
  }
}

export function loadState(): ReviewState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ReviewState;
    if (!parsed.zh || !parsed.en || !Array.isArray(parsed.alignments)) return null;
    return sanitize(parsed);
  } catch {
    return null;
  }
}

export function clearState(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

/** Drop any alignment that references missing paragraphs after reload. */
function sanitize(state: ReviewState): ReviewState {
  const zhIds = new Set(state.zh.paragraphs.map((p) => p.id));
  const enIds = new Set(state.en.paragraphs.map((p) => p.id));
  return {
    ...state,
    alignments: state.alignments.filter(
      (a) => zhIds.has(a.zhId) && enIds.has(a.enId),
    ),
  };
}
