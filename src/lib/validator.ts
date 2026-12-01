import type {
  ColumnRule,
  ColumnType,
  CompareOperator,
  ConstraintKind,
  Dataset,
  DependencyRule,
  Diagnostic,
  RuleRef,
  ValidationResult,
} from "../types";

const TYPE_LABELS: Record<ColumnType, string> = {
  text: "文本",
  integer: "整数",
  decimal: "小数",
  date: "日期",
  boolean: "布尔",
  email: "邮箱",
};

export function typeLabel(type: ColumnType): string {
  return TYPE_LABELS[type];
}

export function isNumericType(type: ColumnType): boolean {
  return type === "integer" || type === "decimal";
}

export function isRangeEligible(type: ColumnType): boolean {
  return isNumericType(type) || type === "date";
}

function isDateValue(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

function isBooleanValue(value: string): boolean {
  return /^(true|false|0|1|yes|no|是|否)$/i.test(value);
}

function isEmailValue(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function isValidType(value: string, type: ColumnType): boolean {
  switch (type) {
    case "text":
      return value.length > 0;
    case "integer":
      return /^-?\d+$/.test(value) && Number.isSafeInteger(Number(value));
    case "decimal":
      return value.trim().length > 0 && Number.isFinite(Number(value));
    case "date":
      return isDateValue(value);
    case "boolean":
      return isBooleanValue(value);
    case "email":
      return isEmailValue(value);
  }
}

function toComparable(value: string): number | string {
  if (value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
  if (isDateValue(value)) return Date.parse(`${value}T00:00:00Z`);
  if (/^(true|yes|是)$/i.test(value)) return 1;
  if (/^(false|no|否)$/i.test(value)) return 0;
  return value;
}

function compareValues(left: string, operator: CompareOperator, right: string): boolean {
  const a = toComparable(left);
  const b = toComparable(right);
  switch (operator) {
    case ">=":
      return a >= b;
    case "<=":
      return a <= b;
    case ">":
      return a > b;
    case "<":
      return a < b;
    case "==":
      return a === b;
    case "!=":
      return a !== b;
  }
}

function displayValue(value: string): string {
  return value.trim() === "" ? "（空）" : value;
}

function hashString(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).toUpperCase().padStart(8, "0");
}

function ruleRef(column: string, constraint: ConstraintKind, dependencyId?: string): RuleRef {
  return { column, constraint, ...(dependencyId ? { dependencyId } : {}) };
}

function hasBoundary(value: string): boolean {
  return value.trim().length > 0;
}

function boundariesAreValid(rule: ColumnRule): boolean {
  if (!isNumericType(rule.type) && rule.type !== "date") return false;
  if (rule.type === "date") {
    return (!hasBoundary(rule.range.min) || isDateValue(rule.range.min)) &&
      (!hasBoundary(rule.range.max) || isDateValue(rule.range.max));
  }
  return (!hasBoundary(rule.range.min) || Number.isFinite(Number(rule.range.min))) &&
    (!hasBoundary(rule.range.max) || Number.isFinite(Number(rule.range.max)));
}

function describeDependency(dep: DependencyRule): string {
  const left = dep.left === "self" ? "本列" : `[${dep.left}]`;
  const right = dep.rightType === "column" ? `[${dep.right}]` : `“${dep.right}”`;
  return `${left} ${dep.operator} ${right}`;
}

export function dependencyLabel(dep: DependencyRule): string {
  return describeDependency(dep);
}

interface StructureOutput {
  diagnostics: Diagnostic[];
  cycleColumns: Set<string>;
}

function validateStructure(dataset: Dataset, rules: ColumnRule[]): StructureOutput {
  const diagnostics: Diagnostic[] = [];
  const cycleColumns = new Set<string>();
  const columns = new Set(dataset.columns);

  for (const rule of rules) {
    if (rule.range.enabled) {
      if (!isRangeEligible(rule.type)) {
        diagnostics.push({
          id: `conflict-range-type-${rule.column}`,
          severity: "error",
          source: "structure",
          kind: "conflict",
          title: `范围约束不适用于「${rule.column}」的 ${typeLabel(rule.type)} 类型`,
          detail: "范围只能用于整数、小数或日期字段；当前规则永远无法通过类型检查。",
          refs: [ruleRef(rule.column, "range"), ruleRef(rule.column, "type")],
        });
      } else if (!boundariesAreValid(rule)) {
        diagnostics.push({
          id: `invalid-range-${rule.column}`,
          severity: "error",
          source: "structure",
          kind: "invalid",
          title: `「${rule.column}」的范围边界格式无效`,
          detail: rule.type === "date" ? "日期边界需使用 YYYY-MM-DD 格式。" : "范围边界必须是有效数字。",
          refs: [ruleRef(rule.column, "range")],
        });
      } else if (hasBoundary(rule.range.min) && hasBoundary(rule.range.max)) {
        const isReversed = rule.type === "date"
          ? rule.range.min > rule.range.max
          : Number(rule.range.min) > Number(rule.range.max);
        if (isReversed) {
          diagnostics.push({
            id: `conflict-range-${rule.column}`,
            severity: "error",
            source: "structure",
            kind: "conflict",
            title: `「${rule.column}」的范围下限高于上限`,
            detail: `${rule.range.min} → ${rule.range.max} 之间不存在可接受值。`,
            refs: [ruleRef(rule.column, "range")],
          });
        } else if (rule.type === "integer") {
          const firstInteger = Math.ceil(Number(rule.range.min));
          const lastInteger = Math.floor(Number(rule.range.max));
          if (firstInteger > lastInteger) {
            diagnostics.push({
              id: `conflict-integer-gap-${rule.column}`,
              severity: "error",
              source: "structure",
              kind: "conflict",
              title: `「${rule.column}」范围内没有整数`,
              detail: "整数类型与该小数范围组合后不存在可接受值。",
              refs: [ruleRef(rule.column, "range"), ruleRef(rule.column, "type")],
            });
          }
        }
      }
    }

    if (rule.pattern.enabled) {
      if (!rule.pattern.source.trim()) {
        diagnostics.push({
          id: `empty-pattern-${rule.column}`,
          severity: "warning",
          source: "structure",
          kind: "invalid",
          title: `「${rule.column}」的正则表达式为空`,
          detail: "启用正则后需要填写匹配模式；当前规则将跳过匹配。",
          refs: [ruleRef(rule.column, "pattern")],
        });
      } else {
        try {
          new RegExp(rule.pattern.source);
        } catch {
          diagnostics.push({
            id: `invalid-pattern-${rule.column}`,
            severity: "error",
            source: "structure",
            kind: "invalid",
            title: `「${rule.column}」的正则语法无效`,
            detail: "表达式无法编译，请检查括号、转义符号或量词。",
            refs: [ruleRef(rule.column, "pattern")],
          });
        }
      }
    }

    for (const dependency of rule.dependencies) {
      if (!dependency.enabled) continue;
      const missing: string[] = [];
      if (dependency.left !== "self" && !columns.has(dependency.left)) missing.push(dependency.left);
      if (dependency.rightType === "column" && !columns.has(dependency.right)) missing.push(dependency.right);
      if (missing.length > 0) {
        diagnostics.push({
          id: `ref-${dependency.id}`,
          severity: "error",
          source: "structure",
          kind: "reference",
          title: `「${rule.column}」的依赖引用了缺失字段`,
          detail: `字段 ${missing.map((item) => `「${item}」`).join("、")} 已不在当前数据集中。`,
          refs: [ruleRef(rule.column, "dependency", dependency.id)],
        });
      }
      const isSelf =
        (dependency.left === "self" && dependency.rightType === "column" && dependency.right === rule.column) ||
        (dependency.left === rule.column && dependency.rightType === "column" && dependency.right === rule.column);
      if (isSelf) {
        diagnostics.push({
          id: `self-${dependency.id}`,
          severity: "error",
          source: "structure",
          kind: "conflict",
          title: `「${rule.column}」存在自引用依赖`,
          detail: `${describeDependency(dependency)} 不引用任何其他字段，若一侧为空将无法判定。`,
          refs: [ruleRef(rule.column, "dependency", dependency.id)],
        });
      }
    }
  }

  interface Edge {
    from: string;
    to: string;
    dependencyId: string;
  }

  const adjacency = new Map<string, Edge[]>();
  for (const column of dataset.columns) adjacency.set(column, []);
  for (const rule of rules) {
    for (const dependency of rule.dependencies) {
      if (!dependency.enabled) continue;
      const refs = new Set<string>();
      if (dependency.left !== "self" && columns.has(dependency.left)) refs.add(dependency.left);
      if (dependency.rightType === "column" && columns.has(dependency.right)) refs.add(dependency.right);
      for (const ref of refs) {
        if (ref === rule.column) continue;
        adjacency.get(ref)?.push({ from: ref, to: rule.column, dependencyId: dependency.id });
      }
    }
  }

  const state = new Map<string, "active" | "done">();
  const chainNodes: string[] = [];
  const chainEdges: Edge[] = [];
  const seenCycles = new Set<string>();

  const visit = (node: string) => {
    state.set(node, "active");
    chainNodes.push(node);
    for (const edge of adjacency.get(node) ?? []) {
      const edgeState = state.get(edge.to);
      if (!edgeState) {
        chainEdges.push(edge);
        visit(edge.to);
        chainEdges.pop();
      } else if (edgeState === "active") {
        const start = chainNodes.indexOf(edge.to);
        if (start === -1) continue;
        const cycleNodes = [...chainNodes.slice(start), edge.to];
        const cycleEdges = [...chainEdges.slice(start), edge];
        const key = [...new Set(cycleNodes)].sort().join("|");
        if (seenCycles.has(key)) continue;
        seenCycles.add(key);
        cycleNodes.forEach((column) => cycleColumns.add(column));
        const refs = cycleEdges.map((item) => ruleRef(item.to, "dependency", item.dependencyId));
        diagnostics.push({
          id: `cycle-${key}`,
          severity: "error",
          source: "structure",
          kind: "cycle",
          title: `检测到 ${cycleNodes.length - 1} 个字段的依赖环`,
          detail: `${cycleNodes.join(" → ")}。环内规则无法形成稳定的求值顺序，后续数据检查已暂停。`,
          refs,
          cycle: cycleNodes,
        });
      }
    }
    chainNodes.pop();
    state.set(node, "done");
  };

  for (const column of dataset.columns) {
    if (!state.has(column)) visit(column);
  }

  return { diagnostics, cycleColumns };
}

function rowSummary(rows: number[]): string {
  const shown = rows.slice(0, 4).map((row) => `第 ${row + 1} 行`).join("、");
  return rows.length > 4 ? `${shown} 等 ${rows.length} 行` : shown;
}

export function validateDataset(dataset: Dataset, rules: ColumnRule[]): ValidationResult {
  const structure = validateStructure(dataset, rules);
  const diagnostics: Diagnostic[] = [...structure.diagnostics];
  const cellDiagnostics: Record<string, Diagnostic[]> = {};
  const ruleByColumn = new Map(rules.map((rule) => [rule.column, rule]));

  const addCell = (rowIndex: number, column: string, diagnostic: Diagnostic) => {
    const key = `${rowIndex}:${column}`;
    cellDiagnostics[key] = [...(cellDiagnostics[key] ?? []), diagnostic];
  };

  const addAggregate = (
    diagnostic: Diagnostic,
    rowsByColumn: Array<{ row: number; column?: string }>,
  ) => {
    if (rowsByColumn.length === 0) return;
    diagnostics.push(diagnostic);
    for (const item of rowsByColumn) addCell(item.row, item.column ?? diagnostic.refs[0]?.column ?? "", diagnostic);
  };

  for (const rule of rules) {
    if (!dataset.columns.includes(rule.column) || structure.cycleColumns.has(rule.column)) continue;
    const column = rule.column;

    const typeRows = dataset.rows
      .map((row, index) => ({ row: index, value: row[column] ?? "" }))
      .filter((item) => item.value.trim() !== "" && !isValidType(item.value, rule.type));
    addAggregate(
      {
        id: `data-type-${column}`,
        severity: "error",
        source: "data",
        kind: "violation",
        title: `「${column}」有 ${typeRows.length} 个值不符合 ${typeLabel(rule.type)} 类型`,
        detail: typeRows.length
          ? `${rowSummary(typeRows.map((item) => item.row))} 无法解析为 ${typeLabel(rule.type)}。`
          : "",
        refs: [ruleRef(column, "type")],
        rowIndexes: typeRows.map((item) => item.row),
      },
      typeRows,
    );

    const requiredRows = rule.required
      ? dataset.rows
        .map((row, index) => ({ row: index, value: row[column] ?? "" }))
        .filter((item) => item.value.trim() === "")
      : [];
    addAggregate(
      {
        id: `data-required-${column}`,
        severity: "error",
        source: "data",
        kind: "violation",
        title: `「${column}」存在必填空值`,
        detail: `${rowSummary(requiredRows.map((item) => item.row))} 为空。`,
        refs: [ruleRef(column, "required")],
        rowIndexes: requiredRows.map((item) => item.row),
      },
      requiredRows,
    );

    if (
      rule.range.enabled &&
      isRangeEligible(rule.type) &&
      boundariesAreValid(rule) &&
      !(hasBoundary(rule.range.min) && hasBoundary(rule.range.max) &&
        (rule.type === "date" ? rule.range.min > rule.range.max : Number(rule.range.min) > Number(rule.range.max)))
    ) {
      const rangeRows = dataset.rows
        .map((row, index) => ({ row: index, value: row[column] ?? "" }))
        .filter((item) => {
          if (!isValidType(item.value, rule.type)) return false;
          const comparable = rule.type === "date" ? item.value : Number(item.value);
          if (hasBoundary(rule.range.min)) {
            const min = rule.type === "date" ? rule.range.min : Number(rule.range.min);
            if (comparable < min) return true;
          }
          if (hasBoundary(rule.range.max)) {
            const max = rule.type === "date" ? rule.range.max : Number(rule.range.max);
            if (comparable > max) return true;
          }
          return false;
        });
      const boundaryText = [
        hasBoundary(rule.range.min) ? `≥ ${rule.range.min}` : "",
        hasBoundary(rule.range.max) ? `≤ ${rule.range.max}` : "",
      ].filter(Boolean).join(" 且 ");
      addAggregate(
        {
          id: `data-range-${column}`,
          severity: "error",
          source: "data",
          kind: "violation",
          title: `「${column}」超出范围 ${boundaryText}`,
          detail: `${rowSummary(rangeRows.map((item) => item.row))} 不满足范围约束。`,
          refs: [ruleRef(column, "range")],
          rowIndexes: rangeRows.map((item) => item.row),
        },
        rangeRows,
      );
    }

    if (rule.pattern.enabled && rule.pattern.source.trim()) {
      let expression: RegExp | null = null;
      try {
        expression = new RegExp(rule.pattern.source);
      } catch {
        expression = null;
      }
      if (expression) {
        const patternRows = dataset.rows
          .map((row, index) => ({ row: index, value: row[column] ?? "" }))
          .filter((item) => item.value.trim() !== "" && !expression!.test(item.value));
        addAggregate(
          {
            id: `data-pattern-${column}`,
            severity: "error",
            source: "data",
            kind: "violation",
            title: `「${column}」有 ${patternRows.length} 个值未匹配正则`,
            detail: `/ ${rule.pattern.source} / · ${rowSummary(patternRows.map((item) => item.row))}`,
            refs: [ruleRef(column, "pattern")],
            rowIndexes: patternRows.map((item) => item.row),
          },
          patternRows,
        );
      }
    }

    if (rule.unique) {
      const values = new Map<string, number[]>();
      dataset.rows.forEach((row, index) => {
        const value = (row[column] ?? "").trim();
        if (!value) return;
        values.set(value, [...(values.get(value) ?? []), index]);
      });
      const duplicateGroups = [...values.entries()].filter(([, rows]) => rows.length > 1);
      if (duplicateGroups.length > 0) {
        const allRows = duplicateGroups.flatMap(([, rows]) => rows);
        const examples = duplicateGroups.slice(0, 3).map(([value, rows]) => `“${value}”（${rows.length} 次）`).join("、");
        diagnostics.push({
          id: `data-unique-${column}`,
          severity: "error",
          source: "data",
          kind: "duplicate",
          title: `「${column}」唯一性冲突`,
          detail: `${duplicateGroups.length} 组重复值：${examples}。涉及 ${rowSummary(allRows)}。`,
          refs: [ruleRef(column, "unique")],
          rowIndexes: allRows,
        });
        for (const row of allRows) addCell(row, column, diagnostics[diagnostics.length - 1]);
      }
    }

    for (const dependency of rule.dependencies) {
      if (!dependency.enabled) continue;
      const refsArePresent =
        (dependency.left === "self" || dataset.columns.includes(dependency.left)) &&
        (dependency.rightType === "value" || dataset.columns.includes(dependency.right));
      if (!refsArePresent || structure.cycleColumns.has(column)) continue;
      const failingRows = dataset.rows
        .map((row, index) => ({
          row: index,
          left: dependency.left === "self" ? row[column] ?? "" : row[dependency.left] ?? "",
          right: dependency.rightType === "column" ? row[dependency.right] ?? "" : dependency.right,
        }))
        .filter((item) => !compareValues(item.left, dependency.operator, item.right));
      addAggregate(
        {
          id: `data-dependency-${dependency.id}`,
          severity: "error",
          source: "data",
          kind: "violation",
          title: `跨列依赖未满足：${describeDependency(dependency)}`,
          detail: failingRows.length
            ? `${rowSummary(failingRows.map((item) => item.row))} · 例：${displayValue(failingRows[0].left)} ${dependency.operator} ${displayValue(failingRows[0].right)}`
            : "",
          refs: [ruleRef(column, "dependency", dependency.id)],
          rowIndexes: failingRows.map((item) => item.row),
        },
        failingRows,
      );
    }
  }

  const rowsWithIssues = new Set<number>();
  for (const [key, issues] of Object.entries(cellDiagnostics)) {
    if (issues.length > 0) rowsWithIssues.add(Number(key.split(":")[0]));
  }

  const fingerprintSource = JSON.stringify({
    dataset: dataset.id,
    rows: dataset.rows,
    rules,
    diagnostics: diagnostics.map((item) => item.id),
  });

  return {
    diagnostics,
    violationsByCell: cellDiagnostics,
    errorCount: diagnostics.filter((item) => item.severity === "error").length,
    warningCount: diagnostics.filter((item) => item.severity === "warning").length,
    validRows: dataset.rows.length - rowsWithIssues.size,
    checkedCells: dataset.rows.length * rules.length,
    fingerprint: hashString(fingerprintSource),
    ranAt: new Date().toISOString(),
  };
}
