export type OpKind =
  | "rename"
  | "unit-convert"
  | "remove-deprecated"
  | "default-change"
  | "move";

export interface PlanOp {
  id: string;
  kind: OpKind;
  path: string;
  description: string;
  before: unknown;
  after: unknown;
  enabled: boolean;
}

export interface ValidationIssue {
  level: "error" | "warning";
  path: string;
  message: string;
}

export interface ValidationReport {
  ok: boolean;
  issues: ValidationIssue[];
}

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export type JsonObject = { [key: string]: JsonValue };
