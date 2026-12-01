export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export type RuleMode = 'keep' | 'mask' | 'drop';
export type Rules = Record<string, RuleMode>;

export type ReferenceStatus = 'resolved' | 'dangling' | 'cycle' | 'shared';

export interface ReferenceInfo {
  pointer: string;
  displayPath: string;
  target: string;
  status: ReferenceStatus;
}

export type NodeKind =
  | 'root'
  | 'object'
  | 'array'
  | 'arrayItem'
  | 'value'
  | 'reference'
  | 'mixed';

export interface PathNode {
  pointer: string;
  parentPointer: string | null;
  displayPath: string;
  label: string;
  kind: NodeKind;
  valueType: string;
  depth: number;
  occurrences: number;
  childKeys: number;
  arrayTotal: number;
  arrayMin: number;
  arrayMax: number;
  valuePreview: string;
  searchText: string;
  children: PathNode[];
  reference?: ReferenceInfo;
}

export interface TreeResult {
  root: PathNode;
  index: PathNode[];
  references: ReferenceInfo[];
  truncated: boolean;
  maxDepth: number;
  scannedValues: number;
}

export interface ArrayChange {
  pointer: string;
  displayPath: string;
  before: number;
  after: number;
  removedItems: number;
}

export interface ArraySummary {
  sourceArrays: number;
  outputArrays: number;
  sourceItems: number;
  outputItems: number;
  removedArrays: number;
  changes: ArrayChange[];
}

export interface ReferenceSummary {
  source: number;
  output: number;
  resolved: number;
  dangling: number;
  cycles: number;
  removed: number;
  addedShared: number;
}

export interface TrimResult {
  value: JsonValue;
  droppedFields: number;
  maskedFields: number;
  arrays: ArraySummary;
  references: ReferenceSummary;
  outputText: string;
  outputBytes: number;
  outputPreview: string;
  previewTruncated: boolean;
}

export interface LoadedSource {
  name: string;
  text: string;
  bytes: Uint8Array;
  hash: string;
  format: string;
}
