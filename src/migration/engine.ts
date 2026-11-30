import type {
  DiffField,
  DiffKind,
  DiscardStat,
  JsonValue,
  MappingRule,
  MigrationResult,
  MigrationSummary,
  NewDimensions,
  NewProject,
  NewRecord,
  OldProject,
  RecordDiff,
  ValidationCheck,
} from "../types";
import { REQUIRED_FIELD_MAP } from "./rules";

type UnknownRecord = Record<string, unknown>;

export function getPath(source: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((value, key) => {
    if (value && typeof value === "object" && key in value) {
      return (value as UnknownRecord)[key];
    }
    return undefined;
  }, source);
}

export function setPath(target: UnknownRecord, path: string, value: unknown): void {
  const parts = path.split(".");
  let cursor = target;
  for (const part of parts.slice(0, -1)) {
    if (!cursor[part] || typeof cursor[part] !== "object") {
      cursor[part] = {};
    }
    cursor = cursor[part] as UnknownRecord;
  }
  cursor[parts.at(-1) ?? path] = value;
}

export function isBlank(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim() === "") ||
    (Array.isArray(value) && value.length === 0)
  );
}

function cloneValue<T>(value: T): T {
  return value === undefined ? value : structuredClone(value);
}

function normalizeText(value: unknown): string {
  return String(value ?? "")
    .replace(/\u3000/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeDate(value: unknown): string {
  const raw = normalizeText(value);
  const match = raw.match(/^(\d{4})[./年-](\d{1,2})[./月-](\d{1,2})日?$/);
  if (!match) return raw;
  const [, year, month, day] = match;
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

const DIMENSION_KEYS: Array<[RegExp, Exclude<keyof NewDimensions, "note">]> = [
  [/底径/, "baseDiameter"],
  [/口径/, "mouthDiameter"],
  [/直径|腹径/, "diameter"],
  [/流尾长|^长|全长/, "length"],
  [/^厚|厚度/, "depth"],
  [/通高|^高|^纵|纵向/, "height"],
  [/^宽|^横|横向/, "width"],
];

export function parseDimensions(value: unknown): {
  dimensions: NewDimensions;
  parsedCount: number;
} {
  const dimensions: NewDimensions = {};
  const segments = normalizeText(value).split(/[；;，,]/);
  let parsedCount = 0;

  for (const segment of segments) {
    const match = segment
      .trim()
      .match(/^(.+?)\s*([0-9]+(?:\.[0-9]+)?)\s*(cm|厘米|mm|毫米)?$/i);
    if (!match) continue;

    const label = match[1].replace(/\s/g, "");
    const key = DIMENSION_KEYS.find(([pattern]) => pattern.test(label))?.[1];
    if (!key || dimensions[key]) continue;

    const sourceUnit = match[3] ?? "cm";
    const factor = /mm|毫米/i.test(sourceUnit) ? 0.1 : 1;
    const number = Number(match[2]) * factor;
    dimensions[key] = {
      value: Number.isInteger(number) ? number : Number(number.toFixed(2)),
      unit: "cm",
    };
    parsedCount += 1;
  }

  if (parsedCount === 0) {
    dimensions.note = normalizeText(value);
  }
  return { dimensions, parsedCount };
}

function transformValue(
  rule: MappingRule,
  raw: unknown,
): { value: unknown; warning?: string; reordered?: boolean } {
  switch (rule.kind) {
    case "direct":
      return { value: rule.id === "accession-no" ? normalizeText(raw) : raw };
    case "enum": {
      const source = normalizeText(raw);
      const mapped = rule.enumMap?.[source];
      if (!mapped) {
        return {
          value: source,
          warning: `${rule.label}「${source}」不在枚举映射中，已保留原值。`,
        };
      }
      return { value: mapped };
    }
    case "sort": {
      const original = Array.isArray(raw) ? raw.map(normalizeText) : [normalizeText(raw)];
      const sorted = [...new Set(original.filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, "zh-CN"),
      );
      const reordered = JSON.stringify(original) !== JSON.stringify(sorted);
      return { value: sorted, reordered };
    }
    case "split":
      return { value: parseDimensions(raw).dimensions };
    case "normalize":
      if (rule.id === "acquired-at") return { value: normalizeDate(raw) };
      if (rule.id === "period") return { value: normalizeText(raw) };
      return { value: normalizeText(raw) };
    default:
      return { value: raw };
  }
}

function classifyChange(rule: MappingRule, before: unknown, after: unknown): DiffKind {
  if (isBlank(before) && !isBlank(after)) return "defaulted";
  if (rule.kind === "enum" && before !== after) return "renamed";
  if (rule.kind === "sort") return "reordered";
  if (rule.kind === "normalize") return "normalized";
  return "changed";
}

function toJsonValue(value: unknown): JsonValue | undefined {
  if (value === undefined) return undefined;
  return value as JsonValue;
}

export function runMigration(
  source: OldProject,
  inputRules: MappingRule[],
  runAt = new Date(),
): MigrationResult {
  const rules = inputRules.map((rule) => ({ ...rule }));
  const activeRules = rules.filter((rule) => rule.enabled);
  const defaultStats = new Map<string, DiscardStat>();
  const discardStats = new Map<string, DiscardStat>();
  const warnings = new Set<string>();
  const recordDiffs: RecordDiff[] = [];
  const records: NewRecord[] = [];

  let defaultsApplied = 0;
  let discardedValues = 0;
  let enumRenames = 0;
  let reorderedArrays = 0;
  let irreversibleChanges = 0;

  for (const oldRecord of source.records) {
    const target: UnknownRecord = {};
    const fields: DiffField[] = [];

    for (const rule of activeRules) {
      const before = getPath(oldRecord, rule.sourcePath);

      if (rule.kind === "discard") {
        if (isBlank(before)) continue;
        discardedValues += 1;
        irreversibleChanges += 1;
        const stat = discardStats.get(rule.sourcePath) ?? {
          path: rule.sourcePath,
          label: rule.label,
          count: 0,
        };
        stat.count += 1;
        discardStats.set(rule.sourcePath, stat);
        fields.push({
          label: rule.label,
          sourcePath: rule.sourcePath,
          targetPath: "—",
          before: toJsonValue(before),
          after: undefined,
          kind: "discarded",
        });
        continue;
      }

      if (!rule.targetPath) continue;

      if (isBlank(before)) {
        if (rule.defaultValue === undefined) continue;
        setPath(target, rule.targetPath, cloneValue(rule.defaultValue));
        defaultsApplied += 1;
        const stat = defaultStats.get(rule.id) ?? {
          path: rule.targetPath,
          label: rule.label,
          count: 0,
        };
        stat.count += 1;
        defaultStats.set(rule.id, stat);
        fields.push({
          label: rule.label,
          sourcePath: rule.sourcePath,
          targetPath: rule.targetPath,
          before: undefined,
          after: toJsonValue(rule.defaultValue),
          kind: "defaulted",
        });
        continue;
      }

      const transformed = transformValue(rule, before);
      if (transformed.warning) warnings.add(transformed.warning);
      if (
        rule.kind === "enum" &&
        transformed.value !== normalizeText(before)
      ) {
        enumRenames += 1;
      }
      if (transformed.reordered) reorderedArrays += 1;
      if (rule.irreversible) irreversibleChanges += 1;
      setPath(target, rule.targetPath, transformed.value);

      if (
        JSON.stringify(before) !== JSON.stringify(transformed.value) ||
        rule.kind === "split"
      ) {
        fields.push({
          label: rule.label,
          sourcePath: rule.sourcePath,
          targetPath: rule.targetPath,
          before: toJsonValue(before),
          after: toJsonValue(transformed.value),
          kind: classifyChange(rule, before, transformed.value),
        });
      }
    }

    records.push(target as unknown as NewRecord);
    recordDiffs.push({
      recordId: oldRecord.inventoryId,
      title: oldRecord.name,
      changedCount: fields.length,
      fields,
    });
  }

  const sourceRequired = source.records.reduce(
    (total, record) =>
      total +
      REQUIRED_FIELD_MAP.filter(
        (field) => !isBlank(getPath(record, field.source)),
      ).length,
    0,
  );
  const targetRequired = records.reduce(
    (total, record) =>
      total +
      REQUIRED_FIELD_MAP.filter(
        (field) => !isBlank(getPath(record, field.target)),
      ).length,
    0,
  );
  const requiredCapacity = source.records.length * REQUIRED_FIELD_MAP.length;
  const accessionNumbers = records.map((record) => record.accessionNo);
  const uniqueAccessions = new Set(accessionNumbers);

  for (const record of records) {
    for (const field of REQUIRED_FIELD_MAP) {
      if (isBlank(getPath(record, field.target))) {
        warnings.add(`${record.accessionNo || "未编号记录"} 缺少必填字段「${field.label}」。`);
      }
    }
  }

  const validations: ValidationCheck[] = [
    {
      id: "count",
      label: "记录总数守恒",
      detail: `旧版 ${source.records.length} 条 · 新版 ${records.length} 条`,
      passed: source.records.length === records.length,
    },
    {
      id: "required",
      label: "必填字段计数一致",
      detail: `迁移前 ${sourceRequired} · 迁移后 ${targetRequired}`,
      passed: sourceRequired === targetRequired,
    },
    {
      id: "completeness",
      label: "必填字段完整",
      detail: `${targetRequired} / ${requiredCapacity} 个必填值`,
      passed: targetRequired === requiredCapacity,
    },
    {
      id: "duplicates",
      label: "馆藏编号唯一",
      detail:
        uniqueAccessions.size === records.length
          ? `${uniqueAccessions.size} 个唯一编号`
          : `${records.length - uniqueAccessions.size} 个重复编号`,
      passed: uniqueAccessions.size === records.length,
    },
  ];

  const summary: MigrationSummary = {
    sourceRecords: source.records.length,
    targetRecords: records.length,
    sourceRequired,
    targetRequired,
    requiredCapacity,
    defaultsApplied,
    discardedValues,
    enumRenames,
    reorderedArrays,
    irreversibleChanges,
  };

  const project: NewProject = {
    schemaVersion: "2.0.0",
    generatedAt: runAt.toISOString(),
    sourceSchema: source.schema,
    institution: {
      id: source.museum.id,
      name: source.museum.name,
      code: source.museum.code,
    },
    records,
  };

  return {
    project,
    summary,
    validations,
    recordDiffs,
    discardStats: [...discardStats.values()].sort((a, b) => a.label.localeCompare(b.label, "zh-CN")),
    defaultStats: [...defaultStats.values()].sort((a, b) => a.label.localeCompare(b.label, "zh-CN")),
    warnings: [...warnings],
    runAt: runAt.toISOString(),
  };
}

export function validateImportedProject(value: unknown): value is OldProject {
  if (!value || typeof value !== "object") return false;
  const project = value as Partial<OldProject>;
  return (
    typeof project.schema === "string" &&
    typeof project.exportedAt === "string" &&
    !Number.isNaN(Date.parse(project.exportedAt)) &&
    !!project.museum &&
    typeof project.museum.id === "string" &&
    typeof project.museum.name === "string" &&
    typeof project.museum.code === "string" &&
    Array.isArray(project.records) &&
    project.records.length > 0 &&
    project.records.every(
      (record) =>
        !!record &&
        typeof record === "object" &&
        typeof record.inventoryId === "string" &&
        typeof record.name === "string",
    )
  );
}

export function countRules(rules: MappingRule[]) {
  const active = rules.filter((rule) => rule.enabled);
  return {
    total: active.length,
    defaults: active.filter((rule) => rule.kind === "default").length,
    discarded: active.filter((rule) => rule.kind === "discard").length,
    irreversible: active.filter(
      (rule) => rule.irreversible && rule.kind !== "discard",
    ).length,
    mapped: active.filter((rule) => rule.targetPath !== null).length,
  };
}
