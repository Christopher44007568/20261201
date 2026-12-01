import type { DocTimelineState } from './types';

export const STORAGE_KEY = 'branch-aware-doc-timeline:v1';

export function saveState(state: DocTimelineState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    console.error('写入本地存储失败', error);
    return false;
  }
}

export function loadState(): DocTimelineState | undefined {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as DocTimelineState;
    if (parsed.version !== 1 || !parsed.events || !parsed.branches) return undefined;
    return parsed;
  } catch (error) {
    console.error('读取本地存储失败', error);
    return undefined;
  }
}

export function clearState(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    console.error('清除本地存储失败', error);
  }
}
