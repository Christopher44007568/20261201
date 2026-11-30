import { createSampleDocument } from "./sample-document";
import type { PersistedWorkspace, WorkspaceUIState } from "./types";

export const STORAGE_KEY = "hengwen-policy-compare:v1";

export const DEFAULT_UI_STATE: WorkspaceUIState = {
  syncScroll: true,
  foldSame: true,
  diffOnly: false,
  leftScroll: 0,
  rightScroll: 0,
  revealedFolds: [],
};

export function createInitialWorkspace(): PersistedWorkspace {
  return {
    version: 1,
    closed: false,
    savedAt: new Date().toISOString(),
    document: createSampleDocument(),
    ui: { ...DEFAULT_UI_STATE },
  };
}

export function loadWorkspace(): PersistedWorkspace {
  if (typeof localStorage === "undefined") return createInitialWorkspace();

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialWorkspace();
    const parsed = JSON.parse(raw) as PersistedWorkspace;
    if (
      parsed.version !== 1 ||
      !parsed.document ||
      !Array.isArray(parsed.document.paragraphs) ||
      parsed.document.paragraphs.length === 0
    ) {
      return createInitialWorkspace();
    }
    return {
      ...parsed,
      ui: { ...DEFAULT_UI_STATE, ...parsed.ui },
    };
  } catch {
    return createInitialWorkspace();
  }
}

export function persistWorkspace(workspace: PersistedWorkspace) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
}
