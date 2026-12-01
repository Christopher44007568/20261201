import { useMemo, useState } from "react";
import { AlertCircle, Check, CircleAlert, Columns3, Search, Table2 } from "lucide-react";
import type { ColumnRule, Dataset, RuleRef, ValidationResult } from "../types";
import { columnLabel } from "../lib/labels";
import { typeLabel } from "../lib/validator";

interface DataTableProps {
  dataset: Dataset;
  rules: ColumnRule[];
  result: ValidationResult;
  onLocate: (ref: RuleRef) => void;
}

export function DataTable({ dataset, rules, result, onLocate }: DataTableProps) {
  const [query, setQuery] = useState("");
  const [errorsOnly, setErrorsOnly] = useState(false);

  const rows = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return dataset.rows
      .map((row, index) => ({ row, index }))
      .filter(({ row, index }) => {
        if (errorsOnly) {
          const hasError = dataset.columns.some(
            (column) => (result.violationsByCell[`${index}:${column}`] ?? []).length > 0,
          );
          if (!hasError) return false;
        }
        if (!normalizedQuery) return true;
        return dataset.columns.some((column) => (row[column] ?? "").toLowerCase().includes(normalizedQuery));
      });
  }, [dataset, errorsOnly, query, result.violationsByCell]);

  const errorRowCount = dataset.rows.filter((_, index) =>
    dataset.columns.some((column) => (result.violationsByCell[`${index}:${column}`] ?? []).length > 0),
  ).length;

  return (
    <section className="data-card">
      <div className="data-card-head">
        <div className="section-heading section-heading--inline">
          <span className="data-head-icon"><Table2 size={18} /></span>
          <div>
            <div className="eyebrow">DATASET PREVIEW</div>
            <h2>数据矩阵</h2>
          </div>
          <span className="data-count">{dataset.rows.length} 行 · {dataset.columns.length} 列</span>
        </div>
        <div className="data-toolbar">
          <label className="search-shell">
            <Search size={15} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索单元格"
            />
          </label>
          <button
            type="button"
            className={`filter-button ${errorsOnly ? "filter-button--active" : ""}`}
            onClick={() => setErrorsOnly((value) => !value)}
          >
            <CircleAlert size={15} />
            仅看异常
            <span>{errorRowCount}</span>
          </button>
        </div>
      </div>

      <div className="table-scroll">
        <table style={{ minWidth: Math.max(760, dataset.columns.length * 120 + 94) }}>
          <thead>
            <tr>
              <th className="row-number-cell">#</th>
              <th className="row-status-cell">状态</th>
              {dataset.columns.map((column) => {
                const rule = rules.find((item) => item.column === column);
                const columnErrors = result.diagnostics.filter(
                  (diagnostic) => diagnostic.source === "data" && diagnostic.refs.some((ref) => ref.column === column),
                ).length;
                return (
                  <th key={column}>
                    <div className="table-column-head">
                      <span>
                        <strong>{columnLabel(column)}</strong>
                        <code>{column}</code>
                      </span>
                      <span className="table-column-type">
                        {rule ? typeLabel(rule.type) : "未知"}
                        {columnErrors > 0 && <i>{columnErrors}</i>}
                      </span>
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ row, index }) => {
              const cells = dataset.columns.map((column) => ({
                column,
                violations: result.violationsByCell[`${index}:${column}`] ?? [],
              }));
              const rowViolations = cells.flatMap((cell) => cell.violations);
              return (
                <tr key={index} className={rowViolations.length > 0 ? "data-row data-row--error" : "data-row"}>
                  <td className="row-number-cell">{String(index + 1).padStart(2, "0")}</td>
                  <td className="row-status-cell">
                    {rowViolations.length === 0 ? (
                      <span className="row-status row-status--ok" title="此行通过全部约束"><Check size={13} /></span>
                    ) : (
                      <span className="row-status row-status--error" title={rowViolations[0].title}>
                        <AlertCircle size={13} />{rowViolations.length}
                      </span>
                    )}
                  </td>
                  {cells.map(({ column, violations }) => (
                    <td
                      key={column}
                      className={violations.length ? "cell--error" : ""}
                      title={violations.map((item) => item.title).join("\n") || undefined}
                    >
                      {violations.length > 0 ? (
                        <button
                          type="button"
                          className="cell-alert"
                          onClick={() => onLocate(violations[0].refs[0])}
                        >
                          <span>{row[column] || "∅"}</span>
                          <AlertCircle size={12} />
                        </button>
                      ) : (
                        <span>{row[column] || <em className="empty-cell">empty</em>}</span>
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && (
          <div className="table-empty">
            <Columns3 size={24} />
            <strong>没有匹配的行</strong>
            <span>调整搜索词或关闭“仅看异常”。</span>
          </div>
        )}
      </div>

      <div className="data-footer">
        <span>显示 {rows.length} / {dataset.rows.length} 行</span>
        <span className="data-footer-legend">
          <i className="legend-dot legend-dot--error" /> 违规单元格
          <i className="legend-dot legend-dot--pass" /> 通过
        </span>
        <span>检查 {result.checkedCells} 个单元格 · 完全本地</span>
      </div>
    </section>
  );
}
