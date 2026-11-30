export const ENVIRONMENT_IDS = ["dev", "staging", "prod"] as const;

export type EnvironmentId = (typeof ENVIRONMENT_IDS)[number];

export interface EnvironmentDefinition {
  id: EnvironmentId;
  label: string;
  english: string;
  shortLabel: string;
  accent: string;
}

export const ENVIRONMENTS: EnvironmentDefinition[] = [
  {
    id: "dev",
    label: "开发环境",
    english: "Development",
    shortLabel: "开发",
    accent: "#2d7a78",
  },
  {
    id: "staging",
    label: "预发布",
    english: "Staging",
    shortLabel: "预发布",
    accent: "#b56b2b",
  },
  {
    id: "prod",
    label: "正式版本",
    english: "Production",
    shortLabel: "正式",
    accent: "#5d5aa8",
  },
];

export interface ApiParameter {
  name: string;
  type: string;
  required: string;
  description: string;
  location?: string;
}

export interface CodeExample {
  id: string;
  label: string;
  language: string;
  code: string;
}

export interface ApiEndpoint {
  id: string;
  method: string;
  path: string;
  title: string;
  description: string;
  parameters: ApiParameter[];
  examples: CodeExample[];
  line: number;
}

export interface ParsedDocument {
  title: string;
  endpoints: ApiEndpoint[];
  warnings: string[];
}

export interface EnvironmentSnapshot {
  id: EnvironmentId;
  fileName: string;
  raw: string;
  loadedAt: string;
  document: ParsedDocument;
}

export type ConflictKind =
  | "parameter-type"
  | "parameter-description"
  | "parameter-required";

export interface EnvironmentValue {
  environment: EnvironmentId;
  value: string;
}

export interface MergeConflict {
  id: string;
  kind: ConflictKind;
  endpointId: string;
  endpointLabel: string;
  parameterName: string;
  title: string;
  values: EnvironmentValue[];
}

export interface MergedParameter {
  name: string;
  values: Partial<Record<EnvironmentId, ApiParameter>>;
  typeChanged: boolean;
  descriptionChanged: boolean;
  requiredChanged: boolean;
  conflicts: MergeConflict[];
}

export interface MergedExample {
  key: string;
  label: string;
  values: Partial<Record<EnvironmentId, CodeExample>>;
  changed: boolean;
}

export interface MergedEndpoint {
  id: string;
  method: string;
  path: string;
  title: string;
  descriptions: Partial<Record<EnvironmentId, string>>;
  descriptionChanged: boolean;
  availableIn: EnvironmentId[];
  parameters: MergedParameter[];
  examples: MergedExample[];
  conflicts: MergeConflict[];
  exampleChanged: boolean;
}

export interface MergeSummary {
  totalConflicts: number;
  typeConflicts: number;
  descriptionConflicts: number;
  exampleChanges: number;
  textChanges: number;
}

export interface MergedWorkspace {
  endpoints: MergedEndpoint[];
  summary: MergeSummary;
}

export const EMPTY_SNAPSHOT_DATA: Record<EnvironmentId, string> = {
  dev: "",
  staging: "",
  prod: "",
};
