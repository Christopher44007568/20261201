import type { NoteMap, PersistedState, Round, AlignSettings } from './types';

const STORAGE_KEY = 'facility-snapshot-aligner:v1';

export const defaultSettings: AlignSettings = {
  immutableFields: ['位置', '规格型号'],
  statusColumn: '状态',
  terminalStatuses: ['已报废', '已拆除'],
  revertedStatuses: ['正常', '在用'],
};

export function loadState(): PersistedState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedState;
    if (parsed.version !== 1) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveState(rounds: Round[], settings: AlignSettings, notes: NoteMap): boolean {
  const payload: PersistedState = { version: 1, rounds, settings, notes };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearState(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* 忽略隐私模式等异常 */
  }
}
