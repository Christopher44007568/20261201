import { PORT_BY_CODE } from "./data";
import { hasOpenIssues } from "./detector";
import type { Filters, WaybillRecord } from "./types";

export const DEFAULT_FILTERS: Filters = {
  port: "ALL",
  issueType: "ALL",
  reviewStatus: "ALL",
  search: "",
};

export function isFilterActive(filters: Filters): boolean {
  return (
    filters.port !== "ALL" ||
    filters.issueType !== "ALL" ||
    filters.reviewStatus !== "ALL" ||
    filters.search.trim() !== ""
  );
}

export function filterWaybills(
  waybills: WaybillRecord[],
  filters: Filters,
): WaybillRecord[] {
  const search = filters.search.trim().toLowerCase();
  return waybills.filter((waybill) => {
    if (filters.port !== "ALL" && waybill.primaryPort !== filters.port) return false;
    if (
      filters.issueType !== "ALL" &&
      !waybill.issues.some(
        (issue) => issue.type === filters.issueType && issue.status === "open",
      )
    ) {
      return false;
    }
    if (filters.reviewStatus === "OPEN" && !hasOpenIssues(waybill)) return false;
    if (filters.reviewStatus === "PENDING" && waybill.reviewStatus !== "pending_review") {
      return false;
    }
    if (filters.reviewStatus === "REVIEWED" && waybill.reviewStatus !== "reviewed") {
      return false;
    }
    if (!search) return true;
    const port = PORT_BY_CODE.get(waybill.primaryPort);
    const haystack = [
      waybill.waybillNo,
      waybill.primaryPort,
      port?.name ?? "",
      ...waybill.sources,
      ...waybill.events.map((event) => event.destinationPortRaw),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(search);
  });
}

export function filterLogsForWaybills<T extends { waybillNo: string }>(
  logs: T[],
  waybillNos: ReadonlySet<string>,
): T[] {
  return logs.filter((log) => waybillNos.has(log.waybillNo));
}
