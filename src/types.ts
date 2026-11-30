export type SourceId = 'baseline' | 'a' | 'b';
export type FieldType = 'text' | 'number' | 'ref' | 'multi';
export type LookupKind = 'address' | 'owner';

export interface SourceMeta {
  id: SourceId;
  short: string;
  name: string;
  table: string;
  tone: string;
}

export interface FieldValue {
  value: string;
  ref?: string;
  lookup?: LookupKind;
}

export interface SourceRecord {
  id: string;
  source: SourceId;
  row: number;
  keys: Record<string, string>;
  fields: Record<string, FieldValue | FieldValue[]>;
  relations: Record<string, string>;
}

export interface FieldDefinition {
  id: string;
  label: string;
  type: FieldType;
  required?: boolean;
  keyDependent?: boolean;
  conflictGroup?: string;
  coherenceKey?: string;
  description: string;
}

export interface DerivedDefinition {
  id: string;
  label: string;
  dependsOn: string[];
  formula: string;
}

export interface KeyPart {
  id: string;
  label: string;
  baselineField: string;
  aField: string;
  bField: string;
}

export interface KeyMapping {
  parts: KeyPart[];
}

export interface RecordGroup {
  id: string;
  membership: string;
  keyValues: string[];
  baseline: SourceRecord[];
  a: SourceRecord[];
  b: SourceRecord[];
  allRecords: SourceRecord[];
}

export interface SourceOption {
  id: string;
  fieldId: string;
  record: SourceRecord;
  value: string;
  ref?: string;
  lookup?: LookupKind;
  valueIndex: number;
  location: string;
  fieldPath: string;
}

export interface FieldSelection {
  fieldId: string;
  optionIds: string[];
  confirmedAt: string;
}

export interface GroupDecisions {
  [fieldId: string]: FieldSelection;
}

export interface DecisionStore {
  [membershipId: string]: GroupDecisions;
}

export interface LookupEntry {
  id: string;
  label: string;
  region?: string;
  detail: string;
}

export interface ReferenceIssue {
  fieldId: string;
  optionId: string;
  message: string;
}

export interface CoherenceIssue {
  fieldId: string;
  message: string;
  otherFieldId: string;
}

export interface FieldResolution {
  field: FieldDefinition;
  selections: FieldSelection[];
  selectedOptions: SourceOption[];
  status: 'resolved' | 'empty' | 'invalid';
  value: string;
  issues: string[];
}

export interface GroupEvaluation {
  group: RecordGroup;
  decisions: GroupDecisions;
  fields: FieldResolution[];
  unresolvedConflicts: FieldConflict[];
  derived: Record<string, string>;
  blockers: string[];
  complete: boolean;
}

export interface ConflictValue {
  value: string;
  locations: string[];
  options: SourceOption[];
}

export interface FieldConflict {
  fieldId: string;
  fieldLabel: string;
  values: ConflictValue[];
  reason: string;
}

export interface StaleDecision {
  membership: string;
  keyValues: string[];
  fieldId: string;
  optionIds: string[];
  reason: string;
}

export interface AppState {
  mapping: KeyMapping;
  decisions: DecisionStore;
  selectedGroupId: string | null;
  activeFieldId: string | null;
  staleDecisions: StaleDecision[];
  saveNotice: string | null;
}

export interface MappingRegroupResult {
  groups: RecordGroup[];
  decisions: DecisionStore;
  staleDecisions: StaleDecision[];
  preserved: number;
  invalidated: number;
}
