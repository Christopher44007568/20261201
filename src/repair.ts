import { PORT_BY_CODE } from "./data";
import type {
  DetectedIssue,
  ProposedChange,
  RepairLog,
  ShipmentEvent,
  ShipmentStatus,
  WaybillRecord,
} from "./types";

type RepairAction = RepairLog["action"];

function eventValue(event: ShipmentEvent, change: ProposedChange): string {
  switch (change.field) {
    case "status":
      return event.status;
    case "eventTime":
      return event.eventTime;
    case "startTime":
      return event.startTime ?? "";
    case "endTime":
      return event.endTime ?? "";
    case "weight":
      return event.weight === null ? "" : String(event.weight);
    case "weightUnit":
      return event.weightUnit ?? "";
    case "destinationPort":
      return event.destinationPort ?? "";
  }
}

function assignChange(event: ShipmentEvent, change: ProposedChange): void {
  switch (change.field) {
    case "status":
      event.status = change.after as ShipmentStatus;
      break;
    case "eventTime":
      event.eventTime = change.after;
      break;
    case "startTime":
      event.startTime = change.after || undefined;
      break;
    case "endTime":
      event.endTime = change.after || undefined;
      break;
    case "weight":
      event.weight = Number(change.after);
      break;
    case "weightUnit":
      event.weightUnit = change.after as ShipmentEvent["weightUnit"];
      break;
    case "destinationPort":
      event.destinationPort = change.after || null;
      break;
  }
}

function primaryPort(events: ShipmentEvent[], fallback: string): string {
  const counts = new Map<string, number>();
  events.forEach((event) => {
    if (!event.destinationPort || !PORT_BY_CODE.has(event.destinationPort)) return;
    counts.set(event.destinationPort, (counts.get(event.destinationPort) ?? 0) + 1);
  });
  return [...counts.entries()].sort((left, right) => right[1] - left[1]).at(0)?.[0] ?? fallback;
}

export function applyIssue(
  waybill: WaybillRecord,
  issueId: string,
  action: RepairAction,
  operator: string,
  repairedAt = new Date().toISOString(),
): { waybill: WaybillRecord; logs: RepairLog[] } {
  const issue = waybill.issues.find((item) => item.id === issueId);
  if (!issue || issue.status !== "open") {
    throw new Error("该异常已处理或不存在");
  }
  if (!issue.autoFixable) {
    throw new Error("该异常无法按本地规则自动修复，请人工核对");
  }

  const events = waybill.events.map((event) => ({ ...event }));
  const logs: RepairLog[] = [];

  issue.changes.forEach((change, index) => {
    const event = events.find((item) => item.id === change.eventId);
    if (!event) return;
    if (eventValue(event, change) !== change.before) return;
    assignChange(event, change);
    logs.push({
      id: `log-${Date.now().toString(36)}-${index}-${Math.random().toString(36).slice(2, 7)}`,
      waybillNo: waybill.waybillNo,
      issueType: issue.type,
      issueTitle: issue.title,
      ruleId: issue.ruleId,
      action,
      operator: operator.trim() || "未署名操作员",
      repairedAt,
      eventId: event.id,
      field: change.field,
      fieldLabel: change.fieldLabel,
      before: change.before,
      after: change.after,
      destinationPort: primaryPort(events, waybill.primaryPort),
      reviewStatus: "pending_review",
    });
  });

  if (!logs.length) {
    throw new Error("字段值已发生变化，请重新分析后再修复");
  }

  const issues = waybill.issues.map((item) =>
    item.id === issue.id ? { ...item, status: "resolved" as const } : item,
  );
  return {
    waybill: {
      ...waybill,
      events,
      issues,
      primaryPort: primaryPort(events, waybill.primaryPort),
      reviewStatus: "pending_review",
      updatedAt: repairedAt,
    },
    logs,
  };
}

export interface BatchResult {
  waybills: WaybillRecord[];
  logs: RepairLog[];
  repairedWaybills: number;
  affectedWaybills: string[];
}

export function repairVisibleWaybills(
  waybills: WaybillRecord[],
  visibleWaybillNos: ReadonlySet<string>,
  operator: string,
  repairedAt = new Date().toISOString(),
): BatchResult {
  const logs: RepairLog[] = [];
  const affectedWaybills: string[] = [];
  const next = waybills.map((waybill) => {
    if (!visibleWaybillNos.has(waybill.waybillNo)) return waybill;
    let current = waybill;
    let repaired = false;
    const issueIds = current.issues
      .filter((issue) => issue.status === "open" && issue.autoFixable)
      .map((issue) => issue.id);
    issueIds.forEach((issueId) => {
      try {
        const result = applyIssue(current, issueId, "batch", operator, repairedAt);
        current = result.waybill;
        logs.push(...result.logs);
        repaired = true;
      } catch {
        // A later issue can be invalidated by an earlier field change.
      }
    });
    if (repaired) affectedWaybills.push(waybill.waybillNo);
    return current;
  });
  return {
    waybills: next,
    logs,
    repairedWaybills: affectedWaybills.length,
    affectedWaybills,
  };
}

export function markReviewed(
  waybill: WaybillRecord,
  updatedAt = new Date().toISOString(),
): WaybillRecord {
  return { ...waybill, reviewStatus: "reviewed", updatedAt };
}

export function openIssueCount(issue: DetectedIssue): number {
  return issue.status === "open" ? 1 : 0;
}
