import { useEffect, useMemo, useState } from "react";
import {
  AtSign,
  Binary,
  CalendarDays,
  ChevronDown,
  CircleCheck,
  Hash,
  Link2,
  Plus,
  Regex,
  ToggleLeft,
  Trash2,
  Type,
} from "lucide-react";
import type {
  ColumnRule,
  ColumnType,
  ConstraintKind,
  Dataset,
  DependencyRule,
  Diagnostic,
  RuleRef,
  ValidationResult,
} from "../types";
import { columnLabel } from "../lib/labels";
import { dependencyLabel, isRangeEligible, typeLabel } from "../lib/validator";

interface FocusTarget extends RuleRef {
  token: number;
}

interface RuleEditorProps {
  dataset: Dataset;
  rules: ColumnRule[];
  result: ValidationResult;
  selectedColumn: string;
  focusTarget: FocusTarget | null;
  onSelectColumn: (column: string) => void;
  onUpdateRule: (column: string, updater: (rule: ColumnRule) => ColumnRule) => void;
  onLocate: (ref: RuleRef) => void;
}

const TYPE_OPTIONS: Array<{ value: ColumnType; label: string }> = [
  { value: "text", label: "文本" },
  { value: "integer", label: "整数" },
  { value: "decimal", label: "小数" },
  { value: "date", label: "日期" },
  { value: "boolean", label: "布尔" },
  { value: "email", label: "邮箱" },
];

const constraintNames: Record<ConstraintKind, string> = {
  type: "类型",
  required: "必填",
  range: "范围",
  pattern: "正则",
  unique: "唯一性",
  dependency: "跨列依赖",
};

function TypeIcon({ type }: { type: ColumnType }) {
  const props = { size: 16, strokeWidth: 1.8 };
  if (type === "integer" || type === "decimal") return <Hash {...props} />;
  if (type === "date") return <CalendarDays {...props} />;
  if (type === "boolean") return <ToggleLeft {...props} />;
  if (type === "email") return <AtSign {...props} />;
  if (type === "text") return <Type {...props} />;
  return <Binary {...props} />;
}

function constraintChips(rule: ColumnRule): string[] {
  const chips = [typeLabel(rule.type)];
  if (rule.required) chips.push("必填");
  if (rule.unique) chips.push("唯一");
  if (rule.range.enabled) {
    const low = rule.range.min || "−∞";
    const high = rule.range.max || "+∞";
    chips.push(`${low}–${high}`);
  }
  if (rule.pattern.enabled) chips.push("正则");
  if (rule.dependencies.some((item) => item.enabled)) {
    chips.push(`${rule.dependencies.filter((item) => item.enabled).length} 依赖`);
  }
  return chips;
}

function columnIssues(column: string, diagnostics: Diagnostic[]): Diagnostic[] {
  return diagnostics.filter((diagnostic) =>
    diagnostic.refs.some((ref) => ref.column === column),
  );
}

function toggleClass(active: boolean): string {
  return `switch ${active ? "switch--on" : ""}`;
}

export function RuleEditor({
  dataset,
  rules,
  result,
  selectedColumn,
  focusTarget,
  onSelectColumn,
  onUpdateRule,
  onLocate,
}: RuleEditorProps) {
  const [expanded, setExpanded] = useState<string | null>(selectedColumn);

  useEffect(() => {
    setExpanded(selectedColumn);
  }, [selectedColumn]);

  useEffect(() => {
    if (!focusTarget) return;
    setExpanded(focusTarget.column);
    const id = `rule-${focusTarget.column}-${focusTarget.constraint}-${focusTarget.dependencyId ?? "main"}`;
    const timer = window.setTimeout(() => {
      const element = document.getElementById(id);
      element?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [focusTarget]);

  const fieldErrors = useMemo(
    () => new Map(rules.map((rule) => [rule.column, columnIssues(rule.column, result.diagnostics).length])),
    [rules, result.diagnostics],
  );

  return (
    <section className="rules-card">
      <div className="section-heading">
        <div>
          <div className="eyebrow">FIELD CONTRACTS</div>
          <h2>字段规则</h2>
        </div>
        <div className="section-meta">
          <span>{rules.length} 个字段</span>
          <span className="meta-dot" />
          <span>{countEnabled(rules)} 项约束</span>
        </div>
      </div>

      <div className="field-list">
        {rules.map((rule, index) => {
          const isOpen = expanded === rule.column;
          const issues = fieldErrors.get(rule.column) ?? 0;
          return (
            <div className={`field-block ${isOpen ? "field-block--open" : ""}`} key={rule.column}>
              <button
                className="field-summary"
                type="button"
                onClick={() => {
                  setExpanded(isOpen ? null : rule.column);
                  onSelectColumn(rule.column);
                }}
                aria-expanded={isOpen}
              >
                <span className="field-index">{String(index + 1).padStart(2, "0")}</span>
                <span className="field-icon"><TypeIcon type={rule.type} /></span>
                <span className="field-name">
                  <strong>{columnLabel(rule.column)}</strong>
                  <code>{rule.column}</code>
                </span>
                <span className="chip-row">
                  {constraintChips(rule).map((chip) => (
                    <span className="rule-chip" key={chip}>{chip}</span>
                  ))}
                </span>
                <span className={`field-health ${issues > 0 ? "field-health--error" : ""}`}>
                  {issues > 0 ? <span>{issues}</span> : <CircleCheck size={16} />}
                </span>
                <ChevronDown className="field-chevron" size={17} />
              </button>

              {isOpen && (
                <FieldForm
                  dataset={dataset}
                  rule={rule}
                  focusTarget={focusTarget}
                  onChange={(updater) => onUpdateRule(rule.column, updater)}
                  onLocate={onLocate}
                />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function countEnabled(rules: ColumnRule[]): number {
  return rules.reduce((total, rule) => {
    return total + 1 + Number(rule.required) + Number(rule.unique) +
      Number(rule.range.enabled) + Number(rule.pattern.enabled) + rule.dependencies.length;
  }, 0);
}

interface FieldFormProps {
  dataset: Dataset;
  rule: ColumnRule;
  focusTarget: FocusTarget | null;
  onChange: (updater: (rule: ColumnRule) => ColumnRule) => void;
  onLocate: (ref: RuleRef) => void;
}

function FieldForm({ dataset, rule, focusTarget, onChange, onLocate }: FieldFormProps) {
  const otherColumns = dataset.columns.filter((column) => column !== rule.column);

  const patch = (changes: Partial<ColumnRule>) => {
    onChange((current) => ({ ...current, ...changes }));
  };

  const addDependency = () => {
    const dependency: DependencyRule = {
      id: `${rule.column}-dep-${Date.now().toString(36)}`,
      enabled: true,
      left: "self",
      operator: ">=",
      rightType: otherColumns.length ? "column" : "value",
      right: otherColumns[0] ?? "",
    };
    patch({ dependencies: [...rule.dependencies, dependency] });
  };

  return (
    <div className="field-form">
      <div className="form-row form-row--controls">
        <label className="control-group">
          <span className="control-label">字段类型</span>
          <div className={`select-shell ${isFocused(focusTarget, rule.column, "type") ? "rule-focus" : ""}`}
            id={`rule-${rule.column}-type-main`}>
            <TypeIcon type={rule.type} />
            <select
              value={rule.type}
              onChange={(event) => patch({ type: event.target.value as ColumnType })}
            >
              {TYPE_OPTIONS.map((option) => (
                <option value={option.value} key={option.value}>{option.label}</option>
              ))}
            </select>
            <ChevronDown size={15} />
          </div>
        </label>

        <div className="control-group">
          <span className="control-label">字段策略</span>
          <div className="toggle-pair">
            <button
              type="button"
              id={`rule-${rule.column}-required-main`}
              className={`${toggleClass(rule.required)} ${isFocused(focusTarget, rule.column, "required") ? "rule-focus" : ""}`}
              onClick={() => patch({ required: !rule.required })}
            >
              <span className="switch-track"><span /></span>
              必填
            </button>
            <button
              type="button"
              id={`rule-${rule.column}-unique-main`}
              className={`${toggleClass(rule.unique)} ${isFocused(focusTarget, rule.column, "unique") ? "rule-focus" : ""}`}
              onClick={() => patch({ unique: !rule.unique })}
            >
              <span className="switch-track"><span /></span>
              唯一
            </button>
          </div>
        </div>
      </div>

      <div className="constraint-grid">
        <div
          className={`constraint-card ${rule.range.enabled ? "constraint-card--active" : ""} ${isFocused(focusTarget, rule.column, "range") ? "rule-focus" : ""}`}
          id={`rule-${rule.column}-range-main`}
        >
          <div className="constraint-head">
            <span>
              <Binary size={15} />
              数值 / 日期范围
            </span>
            <button
              type="button"
              className={toggleClass(rule.range.enabled)}
              onClick={() => patch({ range: { ...rule.range, enabled: !rule.range.enabled } })}
              aria-label="切换范围约束"
            >
              <span className="switch-track"><span /></span>
            </button>
          </div>
          <div className="range-inputs">
            <label>
              <span>下限</span>
              <input
                value={rule.range.min}
                disabled={!rule.range.enabled}
                placeholder={rule.type === "date" ? "YYYY-MM-DD" : "不限"}
                onChange={(event) => patch({ range: { ...rule.range, min: event.target.value } })}
              />
            </label>
            <span className="range-dash">—</span>
            <label>
              <span>上限</span>
              <input
                value={rule.range.max}
                disabled={!rule.range.enabled}
                placeholder={rule.type === "date" ? "YYYY-MM-DD" : "不限"}
                onChange={(event) => patch({ range: { ...rule.range, max: event.target.value } })}
              />
            </label>
          </div>
          {!isRangeEligible(rule.type) && rule.range.enabled && (
            <p className="inline-warning">当前类型不支持范围，已产生规则冲突。</p>
          )}
        </div>

        <div
          className={`constraint-card ${rule.pattern.enabled ? "constraint-card--active" : ""} ${isFocused(focusTarget, rule.column, "pattern") ? "rule-focus" : ""}`}
          id={`rule-${rule.column}-pattern-main`}
        >
          <div className="constraint-head">
            <span>
              <Regex size={15} />
              正则匹配
            </span>
            <button
              type="button"
              className={toggleClass(rule.pattern.enabled)}
              onClick={() => patch({ pattern: { ...rule.pattern, enabled: !rule.pattern.enabled } })}
              aria-label="切换正则约束"
            >
              <span className="switch-track"><span /></span>
            </button>
          </div>
          <div className={`regex-shell ${!rule.pattern.enabled ? "regex-shell--disabled" : ""}`}>
            <span>/</span>
            <input
              value={rule.pattern.source}
              disabled={!rule.pattern.enabled}
              placeholder="^(paid|pending)$"
              spellCheck={false}
              onChange={(event) => patch({ pattern: { ...rule.pattern, source: event.target.value } })}
            />
            <span>/</span>
          </div>
        </div>
      </div>

      <div className="dependency-section">
        <div className="dependency-head">
          <div>
            <span className="control-label">跨列依赖</span>
            <p>本列与其他字段的关系，在所有字段之间进行环路检查。</p>
          </div>
          <button type="button" className="text-button" onClick={addDependency}>
            <Plus size={15} />
            添加依赖
          </button>
        </div>

        {rule.dependencies.length === 0 && (
          <div className="dependency-empty">
            <Link2 size={17} />
            尚未配置跨列关系
          </div>
        )}

        {rule.dependencies.map((dependency) => (
          <DependencyRow
            key={dependency.id}
            targetColumn={rule.column}
            columns={dataset.columns}
            dependency={dependency}
            isFocused={isFocused(focusTarget, rule.column, "dependency", dependency.id)}
            onChange={(next) => patch({
              dependencies: rule.dependencies.map((item) => item.id === dependency.id ? next : item),
            })}
            onDelete={() => patch({
              dependencies: rule.dependencies.filter((item) => item.id !== dependency.id),
            })}
            onLocate={() => onLocate({ column: rule.column, constraint: "dependency", dependencyId: dependency.id })}
          />
        ))}
      </div>

      <div className="form-footer">
        <span><CircleCheck size={14} /> 修改即运行，无需提交</span>
        <span>规则只保存在当前浏览器</span>
      </div>
    </div>
  );
}

function isFocused(
  target: FocusTarget | null,
  column: string,
  constraint: ConstraintKind,
  dependencyId?: string,
): boolean {
  return Boolean(
    target &&
    target.column === column &&
    target.constraint === constraint &&
    (dependencyId ? target.dependencyId === dependencyId : true),
  );
}

interface DependencyRowProps {
  targetColumn: string;
  columns: string[];
  dependency: DependencyRule;
  isFocused: boolean;
  onChange: (dependency: DependencyRule) => void;
  onDelete: () => void;
  onLocate: () => void;
}

function DependencyRow({
  targetColumn,
  columns,
  dependency,
  isFocused,
  onChange,
  onDelete,
  onLocate,
}: DependencyRowProps) {
  const otherColumns = columns.filter((column) => column !== targetColumn);
  const operators: DependencyRule["operator"][] = [">=", "<=", ">", "<", "==", "!="];

  return (
    <div
      className={`dependency-row ${isFocused ? "rule-focus" : ""} ${!dependency.enabled ? "dependency-row--off" : ""}`}
      id={`rule-${targetColumn}-dependency-${dependency.id}`}
    >
      <button
        type="button"
        className={toggleClass(dependency.enabled)}
        onClick={() => onChange({ ...dependency, enabled: !dependency.enabled })}
        aria-label="切换依赖"
      >
        <span className="switch-track"><span /></span>
      </button>
      <button className="dependency-preview" type="button" onClick={onLocate} title="定位这条依赖">
        <Link2 size={14} />
        <code>{dependencyLabel(dependency)}</code>
      </button>
      <div className="dependency-builder">
        <select
          value={dependency.left}
          onChange={(event) => onChange({ ...dependency, left: event.target.value })}
          aria-label="左侧字段"
        >
          <option value="self">本列 [{targetColumn}]</option>
          {otherColumns.map((column) => (
            <option key={column} value={column}>[{column}]</option>
          ))}
        </select>
        <select
          className="operator-select"
          value={dependency.operator}
          onChange={(event) => onChange({ ...dependency, operator: event.target.value as DependencyRule["operator"] })}
          aria-label="比较运算符"
        >
          {operators.map((operator) => <option key={operator} value={operator}>{operator}</option>)}
        </select>
        <select
          value={dependency.rightType}
          onChange={(event) => onChange({
            ...dependency,
            rightType: event.target.value as DependencyRule["rightType"],
            right: event.target.value === "column"
              ? (otherColumns[0] ?? targetColumn)
              : dependency.right,
          })}
          aria-label="右侧类型"
        >
          <option value="column">字段</option>
          <option value="value">固定值</option>
        </select>
        {dependency.rightType === "column" ? (
          <select
            value={dependency.right}
            onChange={(event) => onChange({ ...dependency, right: event.target.value })}
            aria-label="右侧字段"
          >
            {otherColumns.map((column) => (
              <option key={column} value={column}>[{column}]</option>
            ))}
          </select>
        ) : (
          <input
            value={dependency.right}
            onChange={(event) => onChange({ ...dependency, right: event.target.value })}
            placeholder="比较值"
            aria-label="比较值"
          />
        )}
      </div>
      <button className="icon-button icon-button--danger" type="button" onClick={onDelete} aria-label="删除依赖">
        <Trash2 size={15} />
      </button>
    </div>
  );
}
