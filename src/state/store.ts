import type { ImportSource, LogRecord, ResolveStatus } from '../types';
import { applyCandidate, applyManualZone } from '../lib/normalize';

export type DisplayZoneMode = 'utc' | 'source' | 'custom';

export interface AppState {
  records: LogRecord[];
  sources: ImportSource[];
  displayMode: DisplayZoneMode;
  customZone: string;
  statusFilter: ResolveStatus | 'all';
  selectedIds: string[];
  /** 撤销栈：每次批量修正前压入记录快照与说明 */
  undoStack: UndoEntry[];
}

export interface UndoEntry {
  label: string;
  at: number;
  records: LogRecord[];
}

export type AppAction =
  | { type: 'import'; sources: ImportSource[]; records: LogRecord[] }
  | {
      type: 'batch-candidate';
      label: string;
      ids: string[];
      candidateIndex: number;
      action: string;
    }
  | { type: 'manual-zone'; label: string; ids: string[]; zone: string }
  | { type: 'undo' }
  | { type: 'set-display'; mode: DisplayZoneMode; customZone?: string }
  | { type: 'set-filter'; status: ResolveStatus | 'all' }
  | { type: 'toggle-select'; id: string }
  | { type: 'select-all'; ids: string[] }
  | { type: 'clear-selection' }
  | { type: 'reset' };

export const initialState: AppState = {
  records: [],
  sources: [],
  displayMode: 'utc',
  customZone: 'Asia/Shanghai',
  statusFilter: 'all',
  selectedIds: [],
  undoStack: [],
};

function snapshot(state: AppState, label: string): UndoEntry {
  return { label, at: Date.now(), records: state.records };
}

export function reducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'import':
      return {
        ...state,
        sources: [...state.sources, ...action.sources],
        records: [...state.records, ...action.records],
        selectedIds: [],
      };
    case 'batch-candidate': {
      const target = new Set(action.ids);
      const next = state.records.map((r) =>
        target.has(r.id) ? applyCandidate(r, action.candidateIndex, action.action) : r,
      );
      return {
        ...state,
        records: next,
        undoStack: [...state.undoStack, snapshot(state, action.label)],
        selectedIds: [],
      };
    }
    case 'manual-zone': {
      const target = new Set(action.ids);
      const next = state.records.map((r) =>
        target.has(r.id) ? applyManualZone(r, action.zone) : r,
      );
      return {
        ...state,
        records: next,
        undoStack: [...state.undoStack, snapshot(state, action.label)],
        selectedIds: [],
      };
    }
    case 'undo': {
      const last = state.undoStack[state.undoStack.length - 1];
      if (!last) return state;
      return {
        ...state,
        records: last.records,
        undoStack: state.undoStack.slice(0, -1),
        selectedIds: [],
      };
    }
    case 'set-display':
      return {
        ...state,
        displayMode: action.mode,
        customZone: action.customZone ?? state.customZone,
      };
    case 'set-filter':
      return { ...state, statusFilter: action.status };
    case 'toggle-select': {
      const exists = state.selectedIds.includes(action.id);
      return {
        ...state,
        selectedIds: exists
          ? state.selectedIds.filter((id) => id !== action.id)
          : [...state.selectedIds, action.id],
      };
    }
    case 'select-all':
      return { ...state, selectedIds: action.ids };
    case 'clear-selection':
      return { ...state, selectedIds: [] };
    case 'reset':
      return initialState;
    default:
      return state;
  }
}
