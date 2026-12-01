import type { DocDocument, MigrationItem, MigrationSnapshot } from './types';

const STORAGE_KEY = 'annotation-migration-console:v1';

export interface PersistedState {
  items: MigrationItem[];
  snapshots: MigrationSnapshot[];
  oldDoc: DocDocument;
  newDoc: DocDocument;
  updatedAt: string;
}

/** 仅使用浏览器 localStorage，不涉及任何网络存储 */
export function loadState(): PersistedState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PersistedState;
  } catch {
    return null;
  }
}

export function saveState(state: Omit<PersistedState, 'updatedAt'>): void {
  const payload: PersistedState = {
    ...state,
    updatedAt: new Date().toISOString(),
  };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

export function clearState(): void {
  window.localStorage.removeItem(STORAGE_KEY);
}
