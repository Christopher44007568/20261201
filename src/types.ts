/**
 * Shared domain types for the model-free text rule extraction workbench.
 * Every module in src/core is free of DOM APIs so it can run unchanged
 * inside the browser and under the Node.js test runner.
 */

export type RuleType = 'keyword' | 'regex';

export type ContextScope = 'before' | 'after';

export interface ContextConstraint {
  scope: ContextScope;
  /** Literal string that must appear inside the context window. */
  text: string;
  /** Window length in characters, measured from the hit boundary. */
  window: number;
}

export interface ExtractionRule {
  id: string;
  label: string;
  type: RuleType;
  /** Keyword list for type=keyword, or a single regex source for type=regex. */
  pattern: string;
  /** Regex flags for type=regex. The 'g' flag is managed internally. */
  flags: string;
  beforeContext: ContextConstraint | null;
  afterContext: ContextConstraint | null;
  /** Higher value means higher priority. */
  priority: number;
  enabled: boolean;
  /** Stable ordering key, assigned on creation; used for deterministic ties. */
  createdAt: number;
}

export interface CorpusDocument {
  id: string;
  name: string;
  text: string;
}

/** A character index inside one corpus document. */
export interface TextPosition {
  /** Zero-based character offset within the document. */
  offset: number;
  /** Zero-based line index. */
  line: number;
  /** Zero-based column index within the line. */
  column: number;
}

export interface ExtractionHit {
  id: string;
  ruleId: string;
  label: string;
  docId: string;
  docName: string;
  start: TextPosition;
  end: TextPosition;
  /** The exact matched substring. */
  match: string;
  /** Snippet around the match, used as evidence in the UI and exports. */
  evidence: string;
  priority: number;
  /** Rule order used as a deterministic tie-breaker (lower sorts first). */
  ruleOrder: number;
  /** Conflict group id, or null when the hit does not overlap any other hit. */
  conflictGroup: string | null;
  /** Per-conflict decision state. Non-conflict hits are always 'confirmed'. */
  decision: 'confirmed' | 'rejected' | 'pending';
}

export interface ProgressEvent {
  processedDocs: number;
  totalDocs: number;
  hits: number;
  cancelled: boolean;
}

export interface RunResult {
  hits: ExtractionHit[];
  cancelled: boolean;
  elapsedMs: number;
  /** Ordered rule ids actually applied, useful for reproducibility checks. */
  appliedRuleIds: string[];
}

export interface RuleValidation {
  ok: boolean;
  errors: string[];
}

export interface ConflictGroup {
  id: string;
  docId: string;
  hits: ExtractionHit[];
}
