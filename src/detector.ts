import {
  PORT_BY_CODE,
  PORT_MASTER,
  STATUS_META,
  RULES,
} from "./data";
import type {
  DetectedIssue,
  ProposedChange,
  ShipmentEvent,
  ShipmentStatus,
  WaybillRecord,
} from "./types";

const STATUS_BY_RANK = new Map(
  (Object.entries(STATUS_META) as [ShipmentStatus, (typeof STATUS_META)[ShipmentStatus]][]).map(
    ([status, meta]) => [meta.rank, status],
  ),
);

const KG_FACTOR: Record<"KG" | "LB" | "T", number> = {
  KG: 1,
  LB: 0.45359237,
  T: 1000,
};

function issueId(waybillNo: string, type: string, suffix: string): string {
  return `issue-${waybillNo.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${type}-${suffix}`;
}

function change(
  eventId: string,
  field: ProposedChange["field"],
  fieldLabel: string,
  before: string,
  after: string,
  issueKey: string,
  index: number,
): ProposedChange {
  return {
    id: `${issueKey}-change-${index}`,
    eventId,
    field,
    fieldLabel,
    before,
    after,
  };
}

function sortedEvents(events: ShipmentEvent[]): ShipmentEvent[] {
  return [...events].sort((left, right) => {
    const timeDiff = new Date(left.eventTime).getTime() - new Date(right.eventTime).getTime();
    if (timeDiff !== 0) return timeDiff;
    return left.sourceRow - right.sourceRow;
  });
}

function detectStatusRegression(waybillNo: string, events: ShipmentEvent[]): DetectedIssue | null {
  const ordered = sortedEvents(events);
  let highestRank = -1;
  let highestStatus: ShipmentStatus | null = null;
  const regressions: Array<{ event: ShipmentEvent; expected: ShipmentStatus }> = [];

  ordered.forEach((event) => {
    const rank = STATUS_META[event.status].rank;
    if (highestRank >= 0 && rank < highestRank) {
      const expected = STATUS_BY_RANK.get(highestRank) ?? highestStatus;
      if (expected) regressions.push({ event, expected });
    }
    if (rank > highestRank) {
      highestRank = rank;
      highestStatus = event.status;
    }
  });
  if (!regressions.length) return null;

  const key = issueId(waybillNo, "status", "chain");
  const first = regressions[0];
  const changes = regressions.map(({ event, expected }, index) =>
    change(
      event.id,
      "status",
      "事件状态",
      event.status,
      expected,
      key,
      index,
    ),
  );
  return {
    id: key,
    type: "STATUS_REGRESSION",
    ruleId: RULES["R-STATUS-01"].id,
    title: "时间链中的状态发生倒退",
    detail: `${formatEventRef(first.event)} 为“${STATUS_META[first.event.status].label}”，低于此前已到达的“${STATUS_META[first.expected].label}”阶段。`,
    eventIds: regressions.map(({ event }) => event.id),
    changes,
    autoFixable: true,
    status: "open",
  };
}

function formatEventRef(event: ShipmentEvent): string {
  const date = new Date(event.eventTime);
  if (Number.isNaN(date.getTime())) return event.eventTime;
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(date)
    .replace(/\//g, "-");
}

function detectTimeOverlap(waybillNo: string, events: ShipmentEvent[]): DetectedIssue[] {
  const issues: DetectedIssue[] = [];

  const byTime = new Map<string, ShipmentEvent[]>();
  events.forEach((event) => {
    const list = byTime.get(event.eventTime) ?? [];
    list.push(event);
    byTime.set(event.eventTime, list);
  });

  let duplicateIndex = 0;
  byTime.forEach((sameTimeEvents) => {
    const statuses = new Set(sameTimeEvents.map((event) => event.status));
    if (sameTimeEvents.length < 2 || statuses.size < 2) return;
    const ordered = [...sameTimeEvents].sort((left, right) => left.sourceRow - right.sourceRow);
    const key = issueId(waybillNo, "time-bucket", String(duplicateIndex));
    duplicateIndex += 1;
    const changes = ordered.slice(1).map((event, index) => {
      const after = new Date(
        new Date(event.eventTime).getTime() + 60_000 * (index + 1),
      ).toISOString();
      return change(event.id, "eventTime", "事件时间", event.eventTime, after, key, index);
    });
    issues.push({
      id: key,
      type: "TIME_OVERLAP",
      ruleId: RULES["R-TIME-01"].id,
      title: "同一时刻出现不同事件状态",
      detail: `${formatEventRef(ordered[0])} 同时存在 ${statuses.size} 个不同状态，时间桶发生冲突。`,
      eventIds: ordered.map((event) => event.id),
      changes,
      autoFixable: true,
      status: "open",
    });
  });

  const ranged = events
    .filter((event) => event.startTime && event.endTime)
    .sort((left, right) => {
      const leftStart = new Date(left.startTime ?? left.eventTime).getTime();
      const rightStart = new Date(right.startTime ?? right.eventTime).getTime();
      return leftStart - rightStart;
    });

  let rangeIndex = 0;
  for (let index = 1; index < ranged.length; index += 1) {
    const previous = ranged[index - 1];
    const current = ranged[index];
    const previousEnd = new Date(previous.endTime ?? "").getTime();
    const currentStart = new Date(current.startTime ?? current.eventTime).getTime();
    const currentEnd = new Date(current.endTime ?? "").getTime();
    if (!(previousEnd > currentStart && new Date(previous.startTime ?? "").getTime() < currentEnd)) {
      continue;
    }
    const key = issueId(waybillNo, "time-range", String(rangeIndex));
    rangeIndex += 1;
    const trimmedEnd = new Date(Math.max(currentStart, new Date(previous.startTime ?? "").getTime()))
      .toISOString();
    const timeLabel = (value: number): string =>
      new Intl.DateTimeFormat("zh-CN", {
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
        .format(value)
        .replace(/\//g, "-");
    issues.push({
      id: key,
      type: "TIME_OVERLAP",
      ruleId: RULES["R-TIME-02"].id,
      title: "相邻作业区间发生重叠",
      detail: `前一作业区间结束于 ${timeLabel(previousEnd)}，后一作业区间开始于 ${timeLabel(currentStart)}，两个区间存在重叠。`,
      eventIds: [previous.id, current.id],
      changes: [
        change(
          previous.id,
          "endTime",
          "区间结束时间",
          previous.endTime ?? "",
          trimmedEnd,
          key,
          0,
        ),
      ],
      autoFixable: true,
      status: "open",
    });
  }
  return issues;
}

function detectWeightUnit(waybillNo: string, events: ShipmentEvent[]): DetectedIssue | null {
  const units = new Set(events.map((event) => event.weightUnit).filter(Boolean));
  const hasMissing = events.some(
    (event) => event.weight === null || event.weight <= 0 || event.weightUnit === null,
  );
  const hasNonKg = events.some((event) => event.weightUnit !== null && event.weightUnit !== "KG");
  if (!hasMissing && !hasNonKg) return null;

  const key = issueId(waybillNo, "weight", "normalize");
  const changes: ProposedChange[] = [];
  events.forEach((event) => {
    if (
      event.weight === null ||
      event.weight <= 0 ||
      event.weightUnit === null ||
      event.weightUnit === "KG"
    ) {
      return;
    }
    const kilograms = event.weight * KG_FACTOR[event.weightUnit];
    const normalized = Number(kilograms.toFixed(3));
    changes.push(
      change(event.id, "weight", "重量", String(event.weight), String(normalized), key, changes.length),
    );
    changes.push(
      change(
        event.id,
        "weightUnit",
        "重量单位",
        event.weightUnit,
        "KG",
        key,
        changes.length,
      ),
    );
  });

  const mixed = units.size > 1;
  const title = hasMissing
    ? "重量或单位缺失，无法自动换算"
    : mixed
      ? "同一运单混用多种重量单位"
      : "重量单位不是标准千克";
  return {
    id: key,
    type: "WEIGHT_UNIT",
    ruleId: RULES["R-WEIGHT-01"].id,
    title,
    detail: hasMissing
      ? "存在空重量、非正数重量或无法识别的单位，需人工核对原始单据。"
      : `检测到 ${[...units].join(" / ")} 单位，将统一换算为 KG。`,
    eventIds: events
      .filter((event) => changes.some((item) => item.eventId === event.id))
      .map((event) => event.id),
    changes,
    autoFixable: !hasMissing && changes.length > 0,
    status: "open",
  };
}

function mostCommonPort(events: ShipmentEvent[]): string | null {
  const counts = new Map<string, { count: number; latest: number; order: number }>();
  events.forEach((event) => {
    if (!event.destinationPort || !PORT_BY_CODE.has(event.destinationPort)) return;
    const current = counts.get(event.destinationPort) ?? {
      count: 0,
      latest: 0,
      order: Number.MAX_SAFE_INTEGER,
    };
    counts.set(event.destinationPort, {
      count: current.count + 1,
      latest: Math.max(current.latest, new Date(event.eventTime).getTime()),
      order: Math.min(current.order, event.sourceRow),
    });
  });
  return (
    [...counts.entries()]
      .sort((left, right) => {
        if (right[1].count !== left[1].count) return right[1].count - left[1].count;
        if (right[1].latest !== left[1].latest) return right[1].latest - left[1].latest;
        return left[1].order - right[1].order;
      })
      .at(0)?.[0] ?? null
  );
}

function detectPortCode(
  waybillNo: string,
  events: ShipmentEvent[],
): { issue: DetectedIssue | null; primaryPort: string } {
  const target = mostCommonPort(events);
  const validCodes = new Set(
    events
      .map((event) => event.destinationPort)
      .filter((code): code is string => Boolean(code && PORT_BY_CODE.has(code))),
  );
  const hasUnknown = events.some(
    (event) =>
      !event.destinationPort ||
      !PORT_BY_CODE.has(event.destinationPort) ||
      event.destinationPortRaw.trim().toUpperCase() !== event.destinationPort,
  );
  const primaryPort =
    target ??
    PORT_MASTER.find((port) => events.some((event) => event.destinationPort === port.code))?.code ??
    events.find((event) => event.destinationPortRaw)?.destinationPortRaw ??
    "未识别";

  if (!hasUnknown && validCodes.size <= 1) return { issue: null, primaryPort };

  const key = issueId(waybillNo, "port", "normalize");
  const changes: ProposedChange[] = [];
  if (target) {
    events.forEach((event) => {
      const rawNormalized = event.destinationPort;
      const needsChange =
        rawNormalized !== target || event.destinationPortRaw.trim().toUpperCase() !== target;
      if (!needsChange) return;
      changes.push(
        change(
          event.id,
          "destinationPort",
          "目的港代码",
          event.destinationPortRaw || "空",
          target,
          key,
          changes.length,
        ),
      );
    });
  }

  const mixed = validCodes.size > 1;
  return {
    issue: {
      id: key,
      type: "PORT_CODE",
      ruleId: mixed ? RULES["R-PORT-02"].id : RULES["R-PORT-01"].id,
      title: mixed ? "同单目的港代码不一致" : "目的港代码未标准化",
      detail: mixed
        ? `同一运单出现 ${[...validCodes].join(" / ")} 等有效目的港，将统一为 ${target ?? "待人工确认"}。`
        : `目的港值不符合本地主数据${target ? `，建议统一为 ${target}` : "，且无法自动确定目标港口"}。`,
      eventIds: changes.map((item) => item.eventId),
      changes,
      autoFixable: Boolean(target && changes.length > 0),
      status: "open",
    },
    primaryPort,
  };
}

export function analyzeWaybills(
  events: ShipmentEvent[],
  previous: WaybillRecord[] = [],
): WaybillRecord[] {
  const groups = new Map<string, ShipmentEvent[]>();
  events.forEach((event) => {
    const list = groups.get(event.waybillNo) ?? [];
    list.push(event);
    groups.set(event.waybillNo, list);
  });
  const previousMap = new Map(previous.map((waybill) => [waybill.waybillNo, waybill]));

  return [...groups.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([waybillNo, groupedEvents]) => {
      const orderedEvidence = sortedEvents(groupedEvents);
      const statusIssue = detectStatusRegression(waybillNo, orderedEvidence);
      const timeIssues = detectTimeOverlap(waybillNo, orderedEvidence);
      const weightIssue = detectWeightUnit(waybillNo, orderedEvidence);
      const portResult = detectPortCode(waybillNo, orderedEvidence);
      const issues = [
        ...(statusIssue ? [statusIssue] : []),
        ...timeIssues,
        ...(weightIssue ? [weightIssue] : []),
        ...(portResult.issue ? [portResult.issue] : []),
      ];
      const sources = [...new Set(groupedEvents.map((event) => event.sourceName))];
      return {
        waybillNo,
        events: orderedEvidence,
        issues,
        primaryPort: portResult.primaryPort,
        sources,
        reviewStatus: previousMap.get(waybillNo)?.reviewStatus ?? "unreviewed",
        updatedAt: new Date().toISOString(),
      };
    });
}

export function hasOpenIssues(waybill: WaybillRecord): boolean {
  return waybill.issues.some((issue) => issue.status === "open");
}

export function autoFixableCount(waybill: WaybillRecord): number {
  return waybill.issues.filter((issue) => issue.status === "open" && issue.autoFixable).length;
}
