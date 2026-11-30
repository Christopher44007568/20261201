export type JsonPrimitive = string | number | boolean | null;
export type JsonValue =
  | JsonPrimitive
  | JsonValue[]
  | { [key: string]: JsonValue };

export type RuleKind =
  | "direct"
  | "normalize"
  | "enum"
  | "sort"
  | "split"
  | "default"
  | "discard";

export interface MappingRule {
  id: string;
  label: string;
  sourcePath: string;
  targetPath: string | null;
  kind: RuleKind;
  description: string;
  required: boolean;
  irreversible: boolean;
  enabled: boolean;
  defaultValue?: JsonValue;
  enumMap?: Record<string, string>;
  examples?: {
    before: string;
    after: string;
  };
}

export interface OldRecord {
  inventoryId: string;
  name: string;
  category: string;
  era?: string;
  material: string;
  dimensions: string;
  condition: string;
  acquiredAt: string;
  description?: string;
  keywords?: string[];
  donor?: string;
  imagePath?: string;
  internalNotes: string;
  legacyOwner: string;
}

export interface OldProject {
  schema: string;
  exportedAt: string;
  museum: {
    id: string;
    name: string;
    code: string;
  };
  records: OldRecord[];
}

export interface NewDimensions {
  height?: { value: number; unit: string };
  mouthDiameter?: { value: number; unit: string };
  baseDiameter?: { value: number; unit: string };
  diameter?: { value: number; unit: string };
  width?: { value: number; unit: string };
  length?: { value: number; unit: string };
  depth?: { value: number; unit: string };
  note?: string;
}

export interface NewRecord {
  accessionNo: string;
  title: string;
  category: string;
  period?: string;
  material: string;
  dimensions: NewDimensions;
  condition: {
    grade: string;
  };
  acquisition: {
    date: string;
    donor?: string;
  };
  description: string;
  keywords: string[];
  media: {
    primary: string;
  };
}

export interface NewProject {
  schemaVersion: string;
  generatedAt: string;
  sourceSchema: string;
  institution: {
    id: string;
    name: string;
    code: string;
  };
  records: NewRecord[];
}

export type DiffKind =
  | "changed"
  | "added"
  | "removed"
  | "reordered"
  | "renamed"
  | "defaulted"
  | "discarded"
  | "normalized";

export interface DiffField {
  label: string;
  sourcePath: string;
  targetPath: string;
  before: JsonValue | undefined;
  after: JsonValue | undefined;
  kind: DiffKind;
}

export interface RecordDiff {
  recordId: string;
  title: string;
  changedCount: number;
  fields: DiffField[];
}

export interface ValidationCheck {
  id: "count" | "required" | "duplicates" | "completeness";
  label: string;
  detail: string;
  passed: boolean;
}

export interface MigrationSummary {
  sourceRecords: number;
  targetRecords: number;
  sourceRequired: number;
  targetRequired: number;
  requiredCapacity: number;
  defaultsApplied: number;
  discardedValues: number;
  enumRenames: number;
  reorderedArrays: number;
  irreversibleChanges: number;
}

export interface DiscardStat {
  path: string;
  label: string;
  count: number;
}

export interface MigrationResult {
  project: NewProject;
  summary: MigrationSummary;
  validations: ValidationCheck[];
  recordDiffs: RecordDiff[];
  discardStats: DiscardStat[];
  defaultStats: DiscardStat[];
  warnings: string[];
  runAt: string;
}
