import type { CorpusDocument } from '../types.js';

/**
 * Holds loaded corpus documents in memory only.
 * Nothing here touches IndexedDB, network or platform storage, so
 * calling dispose() (or replacing the instance) makes every retained
 * string eligible for garbage collection once references are dropped.
 */
export class CorpusStore {
  private documents: CorpusDocument[] = [];
  private totalChars = 0;

  add(documents: CorpusDocument[]): void {
    for (const doc of documents) {
      this.documents.push(doc);
      this.totalChars += doc.text.length;
    }
  }

  getDocs(): readonly CorpusDocument[] {
    return this.documents;
  }

  get size(): number {
    return this.documents.length;
  }

  get chars(): number {
    return this.totalChars;
  }

  get isEmpty(): boolean {
    return this.documents.length === 0;
  }

  /** Release all loaded text. Subsequent getDocs() returns an empty list. */
  dispose(): void {
    this.documents = [];
    this.totalChars = 0;
  }
}

export interface CorpusStats {
  docs: number;
  chars: number;
}

export function summarize(store: CorpusStore): CorpusStats {
  return { docs: store.size, chars: store.chars };
}
