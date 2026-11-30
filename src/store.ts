import { initialState } from './data';
import type { ManualState } from './types';

const STORAGE_KEY = 'branchline-manual-v1';

const cloneInitial = () => structuredClone(initialState);

export const loadState = (): ManualState => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return cloneInitial();
    const parsed = JSON.parse(saved) as ManualState;
    if (!parsed.models || !parsed.chapters || !parsed.meta) {
      return cloneInitial();
    }
    return parsed;
  } catch {
    return cloneInitial();
  }
};

export const saveState = (state: ManualState) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // The editor remains usable when local storage is unavailable.
  }
};

export const resetState = () => {
  localStorage.removeItem(STORAGE_KEY);
  return cloneInitial();
};
