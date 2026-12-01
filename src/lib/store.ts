import { useEffect, useState } from 'preact/hooks';
import { parseCsvTable } from './csv';
import { alignRounds, detectDuplicates } from './align';
import { buildSampleRounds } from './samples';
import { clearState, defaultSettings, loadState, saveState } from './storage';
import type {
  AlignmentResult,
  AlignSettings,
  NoteMap,
  PairDiff,
  Round,
} from './types';

export type TabId = 'import' | 'conflicts' | 'diffs' | 'records' | 'settings';

interface AppState {
  rounds: Round[];
  settings: AlignSettings;
  notes: NoteMap;
  tab: TabId;
  toast: string | null;
}

let state: AppState = (() => {
  const persisted = loadState();
  return {
    rounds: persisted?.rounds ?? [],
    settings: persisted?.settings ?? defaultSettings,
    notes: persisted?.notes ?? {},
    tab: 'import',
    toast: null,
  };
})();

const listeners = new Set<() => void>();

function emit(): void {
  const ok = saveState(state.rounds, state.settings, state.notes);
  if (!ok) state.toast = '浏览器存储不可用或已满，本次改动未能持久化';
  listeners.forEach((listener) => listener());
}

function setState(patch: Partial<AppState>): void {
  state = { ...state, ...patch };
  emit();
}

export function useStore<T>(selector: (current: AppState) => T): T {
  const [snapshot, setSnapshot] = useState<T>(() => selector(state));
  useEffect(() => {
    const listener = () => setSnapshot(selector(state));
    listeners.add(listener);
    listener();
    return () => {
      listeners.delete(listener);
    };
    // selector 多为内联函数，依赖 state 版本即可保证重算
  });
  return snapshot;
}

export function getState(): AppState {
  return state;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;
export function showToast(message: string): void {
  if (toastTimer) clearTimeout(toastTimer);
  setState({ toast: message });
  toastTimer = setTimeout(() => setState({ toast: null }), 3200);
}

export function setTab(tab: TabId): void {
  setState({ tab });
}

export interface ImportOutcome {
  roundId: string;
  blocked: boolean;
  duplicateKeyCount: number;
  warnings: string[];
}

export async function importCsvFile(file: File): Promise<ImportOutcome> {
  const text = await file.text();
  const parsed = parseCsvTable(text);
  if (parsed.headers.length === 0) {
    throw new Error('CSV 文件为空或缺少表头');
  }
  const idColumn =
    parsed.headers.find((header) => header.includes('编号')) ?? parsed.headers[0];
  const itemColumn =
    parsed.headers.find((header) => header.includes('检查项') || header.includes('检查')) ?? null;
  const round: Round = {
    id: `round-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: file.name.replace(/\.[^.]+$/, ''),
    fileLabel: file.name,
    importedAt: Date.now(),
    headers: parsed.headers,
    rows: parsed.rows,
    idColumn,
    itemColumn,
    duplicateGroups: detectDuplicates(parsed.rows, idColumn, itemColumn),
    resolutions: {},
  };
  setState({ rounds: [...state.rounds, round], tab: 'import' });
  return {
    roundId: round.id,
    blocked: round.duplicateGroups.length > 0,
    duplicateKeyCount: round.duplicateGroups.length,
    warnings: parsed.warnings,
  };
}

export function loadSamples(): void {
  setState({ rounds: buildSampleRounds(), notes: {}, tab: 'conflicts' });
  showToast('已载入 3 轮示例快照（第 2 轮含重复键冲突）');
}

export function removeRound(roundId: string): void {
  setState({ rounds: state.rounds.filter((round) => round.id !== roundId) });
}

export function moveRound(roundId: string, delta: -1 | 1): void {
  const index = state.rounds.findIndex((round) => round.id === roundId);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= state.rounds.length) return;
  const rounds = [...state.rounds];
  [rounds[index], rounds[target]] = [rounds[target], rounds[index]];
  setState({ rounds });
}

export function renameRound(roundId: string, name: string): void {
  setState({
    rounds: state.rounds.map((round) =>
      round.id === roundId ? { ...round, name: name.trim() || round.name } : round,
    ),
  });
}

export function updateKeyColumns(roundId: string, idColumn: string, itemColumn: string | null): void {
  setState({
    rounds: state.rounds.map((round) => {
      if (round.id !== roundId) return round;
      return {
        ...round,
        idColumn,
        itemColumn,
        duplicateGroups: detectDuplicates(round.rows, idColumn, itemColumn),
        resolutions: {},
      };
    }),
  });
}

export function resolveDuplicate(roundId: string, key: string, rowIndex: number): void {
  setState({
    rounds: state.rounds.map((round) =>
      round.id === roundId
        ? { ...round, resolutions: { ...round.resolutions, [key]: rowIndex } }
        : round,
    ),
  });
}

export function undoResolution(roundId: string, key: string): void {
  setState({
    rounds: state.rounds.map((round) => {
      if (round.id !== roundId) return round;
      const resolutions = { ...round.resolutions };
      delete resolutions[key];
      return { ...round, resolutions };
    }),
  });
}

export function updateSettings(patch: Partial<AlignSettings>): void {
  setState({ settings: { ...state.settings, ...patch } });
}

export function saveNote(pairKey: string, recordKey: string, field: string, note: string): void {
  const key = `${pairKey}||${recordKey}||${field}`;
  const notes = { ...state.notes };
  if (note.trim()) notes[key] = note.trim();
  else delete notes[key];
  setState({ notes });
}

export function resetAll(): void {
  clearState();
  setState({ rounds: [], notes: {}, settings: defaultSettings, tab: 'import' });
}

export function selectAlignment(): AlignmentResult {
  return alignRounds(state.rounds, state.settings);
}

export function findPairDiff(alignment: AlignmentResult, pairKey: string): PairDiff[] {
  return alignment.pairDiffs[pairKey] ?? [];
}
