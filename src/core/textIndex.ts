import type { CorpusDocument, TextPosition } from '../types.js';

/**
 * Line offset index for a single document.
 * Built once per run so hit positions can resolve line/column in
 * O(log lines) instead of scanning the whole text for every match.
 */
export class LineIndex {
  /** Character offset of the first character of each line. */
  readonly lineStarts: readonly number[];
  private readonly text: string;

  constructor(text: string) {
    this.text = text;
    const starts: number[] = [0];
    for (let i = 0; i < text.length; i++) {
      if (text.charCodeAt(i) === 10 /* \n */) {
        starts.push(i + 1);
      }
    }
    this.lineStarts = starts;
  }

  /** Resolve an absolute character offset to a 0-based line/column position. */
  positionAt(offset: number): TextPosition {
    const starts = this.lineStarts;
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= offset) {
        lo = mid;
      } else {
        hi = mid - 1;
      }
    }
    return { offset, line: lo, column: offset - starts[lo] };
  }

  /** Build a bounded evidence snippet centered on the match. */
  evidence(start: number, end: number, radius = 40): string {
    const text = this.text;
    const snippetStart = Math.max(0, start - radius);
    const snippetEnd = Math.min(text.length, end + radius);
    const prefix = snippetStart > 0 ? '…' : '';
    const suffix = snippetEnd < text.length ? '…' : '';
    return prefix + text.slice(snippetStart, snippetEnd).replace(/\s+/g, ' ').trim() + suffix;
  }
}

/** Per-document line indexes, held for the lifetime of one extraction run. */
export class CorpusIndex {
  private readonly indexes = new Map<string, LineIndex>();
  readonly docs: CorpusDocument[];

  constructor(docs: CorpusDocument[]) {
    this.docs = docs;
  }

 get(docId: string): LineIndex {
    let index = this.indexes.get(docId);
    if (!index) {
      const doc = this.docs.find((candidate) => candidate.id === docId);
      if (!doc) {
        throw new Error(`Unknown document id: ${docId}`);
      }
      index = new LineIndex(doc.text);
      this.indexes.set(docId, index);
    }
    return index;
  }

  /** Drop every cached index. Called when a run is cancelled or disposed. */
  clear(): void {
    this.indexes.clear();
  }
}
