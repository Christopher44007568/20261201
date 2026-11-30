import { describe, expect, it } from "vitest";
import { analyzeWaybills } from "../src/detector";
import { buildRepairCsv } from "../src/exportCsv";
import { filterWaybills } from "../src/filters";
import { parseCsv, parseInput, parseNdjson } from "../src/parser";
import { applyIssue, repairVisibleWaybills } from "../src/repair";
import { SAMPLE_CSV, SAMPLE_NDJSON } from "../src/data";

const HEADER = "waybillNo,eventTime,status,weight,weightUnit,destinationPort";

function analyzeCsv(rows: string[]) {
  return analyzeWaybills(parseCsv(`${HEADER}\n${rows.join("\n")}`, "fixture.csv").events);
}

describe("input parsing", () => {
  it("parses Chinese CSV headers and quoted cells", () => {
    const result = parseCsv(
      '提运单号,事件时间,状态,重量,重量单位,目的港代码\n"WB-1",2026-11-01 08:00,已揽收,"1,200",KG,上海',
      "中文.csv",
    );
    expect(result.events).toHaveLength(1);
    expect(result.events[0]).toMatchObject({
      waybillNo: "WB-1",
      status: "PICKED_UP",
      weight: 1200,
      weightUnit: "KG",
      destinationPort: "CNSHA",
    });
  });

  it("parses NDJSON and leaves a warning for malformed lines", () => {
    const input = [
      '{"waybillNo":"WB-2","eventTime":"2026-11-01T08:00:00+08:00","status":"CREATED","weight":10,"weightUnit":"kg","destinationPort":"CNNGB"}',
      "{broken",
    ].join("\n");
    const result = parseNdjson(input, "events.ndjson");
    expect(result.events).toHaveLength(1);
    expect(result.warnings).toHaveLength(1);
  });

  it("detects a mixed CSV and NDJSON sample", () => {
    const csv = parseInput(SAMPLE_CSV, "sample.csv");
    const ndjson = parseInput(SAMPLE_NDJSON, "sample.ndjson");
    const waybills = analyzeWaybills([...csv.events, ...ndjson.events]);
    expect(waybills.length).toBe(12);
    expect(csv.events.length + ndjson.events.length).toBeGreaterThan(25);
  });
});

describe("anomaly detection", () => {
  it("detects status regression, weight unit and port code anomalies", () => {
    const [waybill] = analyzeCsv([
      "WB-A,2026-11-01 08:00,已揽收,1000,KG,CNSHA",
      "WB-A,2026-11-01 10:00,已到港,1000,KG,CNSHA",
      "WB-A,2026-11-01 12:00,运输中,2204.62,LB,上海",
    ]);
    const types = waybill.issues.map((issue) => issue.type);
    expect(types).toContain("STATUS_REGRESSION");
    expect(types).toContain("WEIGHT_UNIT");
    expect(types).toContain("PORT_CODE");
  });

  it("detects duplicate timestamps as a time overlap", () => {
    const [waybill] = analyzeCsv([
      "WB-T,2026-11-01 08:00,已创建,100,KG,USLAX",
      "WB-T,2026-11-01 08:00,已揽收,100,KG,USLAX",
    ]);
    expect(waybill.issues.some((issue) => issue.type === "TIME_OVERLAP")).toBe(true);
  });

  it("detects overlapping work ranges", () => {
    const [waybill] = analyzeWaybills(
      parseCsv(
        `${HEADER},startTime,endTime\nWB-R,2026-11-01 08:00,运输中,100,KG,USLAX,2026-11-01 08:00,2026-11-02 08:00\nWB-R,2026-11-01 22:00,已到港,100,KG,USLAX,2026-11-01 22:00,2026-11-02 10:00`,
        "range.csv",
      ).events,
    );
    const overlap = waybill.issues.find((issue) => issue.ruleId === "R-TIME-02");
    expect(overlap?.autoFixable).toBe(true);
    expect(overlap?.changes[0].field).toBe("endTime");
  });
});

describe("repair scope and auditing", () => {
  it("never changes waybills outside the filtered visible set", () => {
    const waybills = analyzeCsv([
      "WB-SHA,2026-11-01 08:00,已到港,100,KG,CNSHA",
      "WB-SHA,2026-11-01 09:00,运输中,100,KG,CNSHA",
      "WB-NGB,2026-11-01 08:00,已到港,200,KG,CNNGB",
      "WB-NGB,2026-11-01 09:00,运输中,200,KG,CNNGB",
      "WB-CLEAN,2026-11-01 08:00,已创建,300,KG,CNSHA",
    ]);
    const visible = filterWaybills(waybills, {
      port: "CNSHA",
      issueType: "ALL",
      reviewStatus: "ALL",
      search: "",
    });
    expect(visible.map((waybill) => waybill.waybillNo)).toEqual(["WB-CLEAN", "WB-SHA"]);
    const hiddenBefore = JSON.stringify(
      waybills.find((waybill) => waybill.waybillNo === "WB-NGB"),
    );
    const result = repairVisibleWaybills(
      waybills,
      new Set(visible.map((waybill) => waybill.waybillNo)),
      "测试处置人",
      "2026-12-01T10:00:00.000Z",
    );
    const hiddenAfter = JSON.stringify(
      result.waybills.find((waybill) => waybill.waybillNo === "WB-NGB"),
    );
    expect(hiddenAfter).toBe(hiddenBefore);
    expect(result.affectedWaybills).toEqual(["WB-SHA"]);
    expect(result.logs.every((log) => log.waybillNo === "WB-SHA")).toBe(true);
  });

  it("normalizes tonnes to KG and records before and after values", () => {
    const [waybill] = analyzeCsv([
      "WB-W,2026-11-01 08:00,已揽收,2.4,吨,CNNGB",
      "WB-W,2026-11-01 10:00,运输中,2400,KG,CNNGB",
    ]);
    const weightIssue = waybill.issues.find((issue) => issue.type === "WEIGHT_UNIT");
    expect(weightIssue).toBeDefined();
    const result = applyIssue(
      waybill,
      weightIssue!.id,
      "single",
      "赵审核",
      "2026-12-01T11:00:00.000Z",
    );
    expect(result.waybill.events[0].weight).toBe(2400);
    expect(result.waybill.events[0].weightUnit).toBe("KG");
    expect(result.logs[0]).toMatchObject({
      operator: "赵审核",
      ruleId: "R-WEIGHT-01",
      before: "2.4",
      after: "2400",
    });
  });

  it("exports operator, rule id and human-readable before/after values", () => {
    const waybills = analyzeCsv([
      "WB-X,2026-11-01 08:00,已到港,100,KG,CNSHA",
      "WB-X,2026-11-01 09:00,运输中,100,KG,CNSHA",
    ]);
    const issue = waybills[0].issues.find((item) => item.type === "STATUS_REGRESSION")!;
    const repaired = applyIssue(
      waybills[0],
      issue.id,
      "batch",
      "王调度",
      "2026-12-01T12:00:00.000Z",
    );
    const csv = buildRepairCsv(repaired.logs, [repaired.waybill]);
    expect(csv).toContain("本地规则编号");
    expect(csv).toContain("R-STATUS-01");
    expect(csv).toContain("王调度");
    expect(csv).toContain("运输中");
    expect(csv).toContain("已到港");
    expect(csv).toContain("批量修复");
  });
});
