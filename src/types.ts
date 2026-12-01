export type ColumnType = "text" | "integer" | "decimal" | "date" | "boolean" | "email";

export type ConstraintKind =
  | "type"
  | "required"
  | "range"
  | "pattern"
  | "unique"
  | "dependency";

export type Severity = "error" | "warning";

export interface RangeRule {
  enabled: boolean;
  min: string;
  max: string;
}

export interface PatternRule {
  enabled: boolean;
  source: string;
}

export type CompareOperator = ">=" | "<=" | ">" | "<" | "==" | "!=";

export interface DependencyRule {
  id: string;
  enabled: boolean;
  left: "self" | string;
  operator: CompareOperator;
  rightType: "column" | "value";
  right: string;
}

export interface ColumnRule {
  column: string;
  type: ColumnType;
  required: boolean;
  unique: boolean;
  range: RangeRule;
  pattern: PatternRule;
  dependencies: DependencyRule[];
}

export interface Dataset {
  id: string;
  name: string;
  description: string;
  columns: string[];
  rows: Record<string, string>[];
  accent?: string;
  builtin: boolean;
}

export interface RuleRef {
  column: string;
  constraint: ConstraintKind;
  dependencyId?: string;
}

export interface Diagnostic {
  id: string;
  severity: Severity;
  source: "structure" | "data";
  kind: "conflict" | "cycle" | "invalid" | "reference" | "violation" | "duplicate";
  title: string;
  detail: string;
  refs: RuleRef[];
  rowIndexes?: number[];
  cycle?: string[];
}

export interface ValidationResult {
  diagnostics: Diagnostic[];
  violationsByCell: Record<string, Diagnostic[]>;
  errorCount: number;
  warningCount: number;
  validRows: number;
  checkedCells: number;
  fingerprint: string;
  ranAt: string;
}

export interface SavedSnapshot {
  version: 1;
  datasetId: string;
  dataset: Dataset;
  rules: ColumnRule[];
  savedAt: string;
  fingerprint: string;
  errorCount: number;
}
