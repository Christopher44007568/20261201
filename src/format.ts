import { ISSUE_META, STATUS_META } from "./data";
import type { IssueType, RepairField, ReviewStatus, ShipmentStatus } from "./types";

const dateTimeFormatter = new Intl.DateTimeFormat("zh-CN", {
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const fullDateFormatter = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

export function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value || "—";
  return dateTimeFormatter.format(date).replace(/\//g, "-");
}

export function formatFullDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value || "—";
  return fullDateFormatter.format(date).replace(/\//g, "-");
}

export function formatFieldValue(field: RepairField, value: string): string {
  if (!value) return "空";
  if (field === "status") {
    return STATUS_META[value as ShipmentStatus]?.label ?? value;
  }
  if (field === "eventTime" || field === "startTime" || field === "endTime") {
    return formatFullDateTime(value);
  }
  if (field === "weightUnit") return value;
  return value;
}

export function issueLabel(type: IssueType): string {
  return ISSUE_META[type].label;
}

export const REVIEW_LABELS: Record<ReviewStatus, string> = {
  unreviewed: "待审核",
  pending_review: "待复核",
  reviewed: "已审核",
};

export function reviewLabel(status: ReviewStatus): string {
  return REVIEW_LABELS[status];
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function escapeCsv(value: string | number): string {
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function compactNumber(value: number): string {
  return new Intl.NumberFormat("zh-CN").format(value);
}
