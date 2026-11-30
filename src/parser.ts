import { PORT_ALIASES, PORT_BY_CODE, STATUS_ALIASES } from "./data";
import type {
  ImportWarning,
  ParsedInput,
  ShipmentEvent,
  ShipmentStatus,
} from "./types";

const HEADER_ALIASES = {
  waybillNo: ["waybillno", "waybill", "billno", "bill", "运单号", "提运单号", "单号", "提单号"],
  eventTime: ["eventtime", "timestamp", "time", "occurredat", "事件时间", "发生时间", "时间"],
  status: ["status", "eventstatus", "事件状态", "状态"],
  weight: ["weight", "grossweight", "重量", "毛重"],
  weightUnit: ["weightunit", "unit", "重量单位", "单位"],
  destinationPort: [
    "destinationport",
    "portcode",
    "destination",
    "port",
    "目的港代码",
    "目的港",
    "港口代码",
  ],
  startTime: ["starttime", "startat", "开始时间", "作业开始"],
  endTime: ["endtime", "endat", "结束时间", "作业结束"],
} as const;

type CanonicalField = keyof typeof HEADER_ALIASES;
type RawRow = Record<string, string>;

function canonicalKey(value: string): string {
  return value
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[\s_\-()（）/]/g, "");
}

function normalizeStatus(value: string): ShipmentStatus | null {
  const key = value.trim().toUpperCase().replace(/[\s-]+/g, "_");
  return STATUS_ALIASES[key] ?? STATUS_ALIASES[value.trim()] ?? null;
}

function normalizePort(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const upper = trimmed.toUpperCase().replace(/\s+/g, " ");
  const withoutSuffix = upper.endsWith("港") ? upper.slice(0, -1) : upper;
  const alias = PORT_ALIASES[upper] ?? PORT_ALIASES[withoutSuffix];
  if (alias) return alias;
  const compact = upper.replace(/\s+/g, "");
  if (/^[A-Z]{2}[A-Z0-9]{3}$/.test(compact)) return compact;
  return null;
}

function normalizeWeightUnit(value: string): "KG" | "LB" | "T" | null {
  const key = value.trim().toUpperCase().replace(/[\s.]/g, "");
  if (["KG", "KGS", "KILOGRAM", "KILOGRAMS", "千克", "公斤"].includes(key)) return "KG";
  if (["LB", "LBS", "POUND", "POUNDS", "磅"].includes(key)) return "LB";
  if (["T", "TON", "TONS", "吨", "公吨"].includes(key)) return "T";
  return null;
}

function splitWeight(value: string): { weight: number | null; inferredUnit: string } {
  const cleaned = value.trim().replace(/,/g, "");
  const match = cleaned.match(/^(-?\d+(?:\.\d+)?)\s*([a-zA-Z\u4e00-\u9fa5]*)$/);
  if (!match) return { weight: null, inferredUnit: "" };
  return { weight: Number(match[1]), inferredUnit: match[2] ?? "" };
}

function parseTime(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\d{10,13}$/.test(trimmed)) {
    const numeric = Number(trimmed);
    const date = new Date(trimmed.length === 10 ? numeric * 1000 : numeric);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  const normalized = trimmed
    .replace(/[年/.]/g, "-")
    .replace(/月/g, "-")
    .replace(/日/g, "")
    .replace(/\s+/, "T");
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function pick(row: RawRow, field: CanonicalField): string {
  const aliases = HEADER_ALIASES[field];
  for (const alias of aliases) {
    const value = row[canonicalKey(alias)];
    if (value !== undefined && value !== "") return value;
  }
  return "";
}

function stableId(seed: string): string {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `ev-${(hash >>> 0).toString(36)}`;
}

function rowToEvent(
  row: RawRow,
  sourceName: string,
  sourceRow: number,
  warnings: ImportWarning[],
): ShipmentEvent | null {
  const waybillNo = pick(row, "waybillNo").trim().toUpperCase();
  const statusRaw = pick(row, "status").trim();
  const eventTimeRaw = pick(row, "eventTime").trim();
  if (!waybillNo) {
    warnings.push({ source: sourceName, row: sourceRow, message: "缺少运单号，已跳过" });
    return null;
  }
  const status = normalizeStatus(statusRaw);
  if (!status) {
    warnings.push({
      source: sourceName,
      row: sourceRow,
      message: `${waybillNo} 的状态“${statusRaw || "空"}”无法识别，已跳过`,
    });
    return null;
  }
  const eventTime = parseTime(eventTimeRaw);
  if (!eventTime) {
    warnings.push({
      source: sourceName,
      row: sourceRow,
      message: `${waybillNo} 的事件时间“${eventTimeRaw || "空"}”无效，已跳过`,
    });
    return null;
  }

  const weightCell = pick(row, "weight");
  const parsedWeight = splitWeight(weightCell);
  const unitCell = pick(row, "weightUnit") || parsedWeight.inferredUnit;
  const startTime = parseTime(pick(row, "startTime")) ?? undefined;
  const endTime = parseTime(pick(row, "endTime")) ?? undefined;

  return {
    id: stableId(`${sourceName}|${sourceRow}|${waybillNo}|${eventTime}|${status}`),
    waybillNo,
    status,
    statusRaw,
    eventTime,
    startTime,
    endTime: endTime ?? undefined,
    weight: parsedWeight.weight,
    weightUnit: normalizeWeightUnit(unitCell),
    weightUnitRaw: unitCell,
    destinationPort: normalizePort(pick(row, "destinationPort")),
    destinationPortRaw: pick(row, "destinationPort"),
    sourceRow,
    sourceName,
    raw: row,
  };
}

function parseCsvRows(text: string): { headers: string[]; rows: string[][] } {
  const headers: string[] = [];
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];
    if (char === '"') {
      if (quoted && next === '"') {
        field += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }
    if (char === "," && !quoted) {
      row.push(field.trim());
      field = "";
      continue;
    }
    if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && next === "\n") index += 1;
      row.push(field.trim());
      field = "";
      const meaningful = row.some((cell) => cell !== "");
      if (meaningful) {
        if (headers.length === 0) headers.push(...row.map((cell) => cell.replace(/^\uFEFF/, "")));
        else rows.push(row);
      }
      row = [];
      continue;
    }
    field += char;
  }

  row.push(field.trim());
  if (row.some((cell) => cell !== "")) {
    if (headers.length === 0) headers.push(...row.map((cell) => cell.replace(/^\uFEFF/, "")));
    else rows.push(row);
  }
  return { headers, rows };
}

export function parseCsv(text: string, sourceName: string): ParsedInput {
  const warnings: ImportWarning[] = [];
  const { headers, rows } = parseCsvRows(text);
  if (!headers.length) {
    return {
      events: [],
      warnings: [{ source: sourceName, row: 1, message: "文件为空或缺少表头" }],
      format: "csv",
    };
  }
  const keys = headers.map(canonicalKey);
  const recognized = (Object.keys(HEADER_ALIASES) as CanonicalField[]).some((field) =>
    HEADER_ALIASES[field].some((alias) => keys.includes(canonicalKey(alias))),
  );
  if (!recognized) {
    warnings.push({ source: sourceName, row: 1, message: "未识别到提运单号、状态或事件时间列" });
  }

  const events: ShipmentEvent[] = [];
  rows.forEach((cells, rowIndex) => {
    if (cells.every((cell) => !cell)) return;
    const raw: RawRow = {};
    headers.forEach((header, columnIndex) => {
      raw[canonicalKey(header)] = cells[columnIndex] ?? "";
    });
    const event = rowToEvent(raw, sourceName, rowIndex + 2, warnings);
    if (event) events.push(event);
  });
  return { events, warnings, format: "csv" };
}

export function parseNdjson(text: string, sourceName: string): ParsedInput {
  const warnings: ImportWarning[] = [];
  const events: ShipmentEvent[] = [];
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  lines.forEach((line, index) => {
    if (!line.trim()) return;
    try {
      const parsed = JSON.parse(line) as Record<string, unknown>;
      if (!parsed || Array.isArray(parsed) || typeof parsed !== "object") {
        warnings.push({ source: sourceName, row: index + 1, message: "该行不是 JSON 对象，已跳过" });
        return;
      }
      const raw: RawRow = {};
      Object.entries(parsed).forEach(([key, value]) => {
        raw[canonicalKey(key)] = value === null || value === undefined ? "" : String(value);
      });
      const event = rowToEvent(raw, sourceName, index + 1, warnings);
      if (event) events.push(event);
    } catch {
      warnings.push({ source: sourceName, row: index + 1, message: "JSON 解析失败，已跳过" });
    }
  });
  return { events, warnings, format: "ndjson" };
}

export function parseInput(text: string, sourceName: string): ParsedInput {
  const trimmed = text.replace(/^\uFEFF/, "").trimStart();
  const isNdjson = /\.(ndjson|jsonl)$/i.test(sourceName) || trimmed.startsWith("{");
  return isNdjson ? parseNdjson(text, sourceName) : parseCsv(text, sourceName);
}

export function formatWeight(weight: number | null, unit: "KG" | "LB" | "T" | null): string {
  if (weight === null || !Number.isFinite(weight)) return "—";
  const value = Number.isInteger(weight)
    ? String(weight)
    : weight.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
  return `${value} ${unit ?? ""}`.trim();
}

export function portLabel(code: string | null): string {
  if (!code) return "目的港缺失";
  return PORT_BY_CODE.get(code)?.name ?? code;
}
