/** 应用状态：决定集、撤销栈、保存/取消合并、localStorage 持久化。 */
import type { AlignRow, Choice, Decision } from './types.js';

const STORAGE_KEY = 'transcript-merge:decisions:v1';

type Listener = () => void;

interface UndoEntry {
  rowId: string;
  prev: Decision | null;
}

function cloneDecisions(src: ReadonlyMap<string, Decision>): Map<string, Decision> {
  return new Map([...src].map(([k, v]) => [k, { ...v }]));
}

export class MergeStore {
  readonly rows: AlignRow[];
  /** 工作区决定（未保存的修改也在这里）。 */
  decisions = new Map<string, Decision>();
  /** 最近一次保存的快照——“取消合并”恢复到此状态。 */
  private saved = new Map<string, Decision>();
  private undoStack: UndoEntry[] = [];
  private listeners = new Set<Listener>();

  constructor(rows: AlignRow[]) {
    this.rows = rows;
    this.saved = this.loadPersisted();
    this.decisions = cloneDecisions(this.saved);
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  get dirty(): boolean {
    if (this.decisions.size !== this.saved.size) return true;
    for (const [k, v] of this.decisions) {
      const s = this.saved.get(k);
      if (!s || s.choice !== v.choice || s.rationale !== v.rationale) return true;
    }
    return false;
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  setChoice(rowId: string, choice: Choice): void {
    const prev = this.decisions.get(rowId) ?? null;
    const next: Decision = {
      rowId,
      choice,
      rationale: prev?.rationale ?? '',
      decidedAt: Date.now(),
    };
    this.undoStack.push({ rowId, prev });
    this.decisions.set(rowId, next);
    this.emit();
  }

  setRationale(rowId: string, rationale: string): void {
    const prev = this.decisions.get(rowId) ?? null;
    const next: Decision = prev
      ? { ...prev, rationale, decidedAt: Date.now() }
      : { rowId, choice: 'A', rationale, decidedAt: Date.now() };
    this.undoStack.push({ rowId, prev });
    this.decisions.set(rowId, next);
    this.emit();
  }

  clearDecision(rowId: string): void {
    const prev = this.decisions.get(rowId) ?? null;
    if (!prev) return;
    this.undoStack.push({ rowId, prev });
    this.decisions.delete(rowId);
    this.emit();
  }

  undo(): void {
    const entry = this.undoStack.pop();
    if (!entry) return;
    if (entry.prev) this.decisions.set(entry.rowId, entry.prev);
    else this.decisions.delete(entry.rowId);
    this.emit();
  }

  /** 保存合并：写入 localStorage 并更新恢复快照。 */
  save(): void {
    this.saved = cloneDecisions(this.decisions);
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify([...this.saved.values()]),
      );
    } catch {
      /* 隐私模式等场景下静默失败，内存状态仍有效 */
    }
    this.emit();
  }

  /**
   * 取消合并：放弃工作区全部未保存修改，
   * 恢复到最后保存的选择状态；原始两个版本始终不被修改。
   */
  cancelMerge(): void {
    this.decisions = cloneDecisions(this.saved);
    this.undoStack = [];
    this.emit();
  }

  private loadPersisted(): Map<string, Decision> {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return new Map();
      const arr = JSON.parse(raw) as Decision[];
      return new Map(arr.map((d) => [d.rowId, d]));
    } catch {
      return new Map();
    }
  }
}
