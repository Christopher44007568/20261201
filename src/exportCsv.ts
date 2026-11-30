import { ISSUE_META, PORT_BY_CODE } from "./data";
import { escapeCsv, formatFieldValue, REVIEW_LABELS } from "./format";
import type { RepairLog, WaybillRecord } from "./types";

export function buildRepairCsv(
  logs: RepairLog[],
  waybills: WaybillRecord[],
): string {
  const reviewByWaybill = new Map(waybills.map((waybill) => [waybill.waybillNo, waybill.reviewStatus]));
  const headers = [
    "序号",
    "运单号",
    "异常类型",
    "异常说明",
    "本地规则编号",
    "处置方式",
    "处置人",
    "处置时间",
    "事件ID",
    "修改字段",
    "修复前值",
    "修复后值",
    "当前审核状态",
    "目的港",
  ];
  const rows = logs.map((log, index) => {
    const reviewStatus = reviewByWaybill.get(log.waybillNo) ?? log.reviewStatus;
    const port = PORT_BY_CODE.get(log.destinationPort);
    return [
      index + 1,
      log.waybillNo,
      ISSUE_META[log.issueType].label,
      log.issueTitle,
      log.ruleId,
      log.action === "batch" ? "批量修复" : log.action === "single" ? "逐单修复" : "人工修正",
      log.operator,
      log.repairedAt,
      log.eventId,
      log.fieldLabel,
      formatFieldValue(log.field, log.before),
      formatFieldValue(log.field, log.after),
      REVIEW_LABELS[reviewStatus],
      port ? `${port.code} ${port.name}` : log.destinationPort,
    ].map(escapeCsv);
  });
  return [headers.map(escapeCsv), ...rows].map((row) => row.join(",")).join("\r\n");
}
