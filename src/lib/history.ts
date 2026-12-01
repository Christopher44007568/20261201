import type { HistorySnapshot } from './types';

export class HistoryStack {
  private undoStack: HistorySnapshot[] = [];
  private redoStack: HistorySnapshot[] = [];

  constructor(private readonly limit = 30) {}

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  get undoCount(): number {
    return this.undoStack.length;
  }

  get redoCount(): number {
    return this.redoStack.length;
  }

  record(snapshot: HistorySnapshot): void {
    const top = this.undoStack[this.undoStack.length - 1];
    if (top?.text === snapshot.text) {
      return;
    }

    this.undoStack.push(snapshot);
    if (this.undoStack.length > this.limit) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  undo(current: HistorySnapshot): HistorySnapshot | null {
    const target = this.undoStack.pop();
    if (!target) {
      return null;
    }

    this.redoStack.push(current);
    return target;
  }

  redo(current: HistorySnapshot): HistorySnapshot | null {
    const target = this.redoStack.pop();
    if (!target) {
      return null;
    }

    this.undoStack.push(current);
    return target;
  }

  clear(): void {
    this.undoStack = [];
    this.redoStack = [];
  }
}
