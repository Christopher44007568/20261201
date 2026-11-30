/**
 * Core domain types. The engine is intentionally framework-agnostic and pure:
 * every transformation is a deterministic function of its input table and step
 * configuration, with no clock, randomness, network or storage access.
 */

export type Row = Record<string, string>;

export interface Table {
  /** Ordered column names; row objects are keyed by these names. */
  columns: string[];
  rows: Row[];
}

export type StepType = 'rename' | 'split' | 'concat' | 'enum' | 'dropEmpty';

export interface BaseStep {
  id: string;
  type: StepType;
  /** Human-editable label, never used in computations. */
  name: string;
  /** Disabled steps are skipped but remain in the configuration. */
  enabled: boolean;
}

export interface RenameStep extends BaseStep {
  type: 'rename';
  sourceColumn: string;
  targetColumn: string;
}

export interface SplitStep extends BaseStep {
  type: 'split';
  sourceColumn: string;
  /** Output column for the piece before the last/any delimiter. */
  targetColumns: string[];
  delimiter: string;
  /** Keep reading beyond the first delimiter into the last target column. */
  restIntoLast: boolean;
  /** Drop the source column after splitting. */
  removeSource: boolean;
}

export interface ConcatStep extends BaseStep {
  type: 'concat';
  sourceColumns: string[];
  targetColumn: string;
  separator: string;
  /** Skip empty cell values instead of emitting empty segments. */
  skipEmpty: boolean;
  removeSources: boolean;
}

export interface EnumStep extends BaseStep {
  type: 'enum';
  sourceColumn: string;
  targetColumn: string;
  /** value -> canonical label. Keys are compared case-sensitively. */
  mappings: { from: string; to: string }[];
  /** Value used when no mapping matches. Empty string means "leave untouched". */
  fallback: string;
  /** Match mapping keys case-insensitively. */
  ignoreCase: boolean;
  removeSource: boolean;
}

export interface DropEmptyStep extends BaseStep {
  type: 'dropEmpty';
  /** A row is dropped when every listed column is blank. */
  columns: string[];
  /** Treat whitespace-only cells as blank. */
  trimWhitespace: boolean;
}

export type Step =
  | RenameStep
  | SplitStep
  | ConcatStep
  | EnumStep
  | DropEmptyStep;

export interface PipelineConfig {
  version: 1;
  steps: Step[];
}

/** A single before/after example derived from real rows. */
export interface StepExample {
  rowIndex: number;
  before: Row;
  after: Row;
}

export interface StepResult {
  stepId: string;
  status: 'success' | 'error' | 'disabled';
  input: Table;
  output: Table;
  /** Rows whose content (or membership, for drops) changed. */
  affectedRows: number;
  error?: string;
  examples: StepExample[];
}

export interface PipelineResult {
  steps: StepResult[];
  /** Output of the last enabled, non-failing step (or the input table). */
  final: Table;
  hasErrors: boolean;
}

export const STEP_TYPE_LABELS: Record<StepType, string> = {
  rename: '重命名',
  split: '拆分',
  concat: '拼接',
  enum: '枚举归一',
  dropEmpty: '剔除空行',
};
