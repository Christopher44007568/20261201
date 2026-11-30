export type ShipmentStatus =
  | "CREATED"
  | "PICKED_UP"
  | "IN_TRANSIT"
  | "ARRIVED"
  | "CUSTOMS"
  | "DELIVERED";

export type IssueType =
  | "STATUS_REGRESSION"
  | "TIME_OVERLAP"
  | "WEIGHT_UNIT"
  | "PORT_CODE";

export type RepairField =
  | "status"
  | "eventTime"
  | "startTime"
  | "endTime"
  | "weight"
  | "weightUnit"
  | "destinationPort";

export interface ShipmentEvent {
  id: string;
  waybillNo: string;
  status: ShipmentStatus;
  statusRaw: string;
  eventTime: string;
  startTime?: string;
  endTime?: string;
  weight: number | null;
  weightUnit: "KG" | "LB" | "T" | null;
  weightUnitRaw: string;
  destinationPort: string | null;
  destinationPortRaw: string;
  sourceRow: number;
  sourceName: string;
  raw: Record<string, string>;
}

export interface ProposedChange {
  id: string;
  eventId: string;
  field: RepairField;
  fieldLabel: string;
  before: string;
  after: string;
}

export interface DetectedIssue {
  id: string;
  type: IssueType;
  ruleId: string;
  title: string;
  detail: string;
  eventIds: string[];
  changes: ProposedChange[];
  autoFixable: boolean;
  status: "open" | "resolved";
}

export type ReviewStatus = "unreviewed" | "pending_review" | "reviewed";

export interface WaybillRecord {
  waybillNo: string;
  events: ShipmentEvent[];
  issues: DetectedIssue[];
  primaryPort: string;
  sources: string[];
  reviewStatus: ReviewStatus;
  updatedAt: string;
}

export interface RepairLog {
  id: string;
  waybillNo: string;
  issueType: IssueType;
  issueTitle: string;
  ruleId: string;
  action: "batch" | "single" | "manual";
  operator: string;
  repairedAt: string;
  eventId: string;
  field: RepairField;
  fieldLabel: string;
  before: string;
  after: string;
  destinationPort: string;
  reviewStatus: ReviewStatus;
}

export interface ImportWarning {
  source: string;
  row: number;
  message: string;
}

export interface ParsedInput {
  events: ShipmentEvent[];
  warnings: ImportWarning[];
  format: "csv" | "ndjson";
}

export interface AppState {
  waybills: WaybillRecord[];
  logs: RepairLog[];
  operator: string;
  lastImportedAt: string | null;
}

export interface Filters {
  port: string;
  issueType: IssueType | "ALL";
  reviewStatus: "ALL" | "OPEN" | "PENDING" | "REVIEWED";
  search: string;
}

export interface RuleDefinition {
  id: string;
  type: IssueType;
  name: string;
  description: string;
}
