import { useEffect, useMemo, useState } from "react";
import {
  ENVIRONMENTS,
  ENVIRONMENT_IDS,
  type EnvironmentId,
  type MergedEndpoint,
  type MergedExample,
} from "../types";
import {
  changedLineNumbers,
  countCodeChanges,
  type LineDiffType,
} from "../lib/diff";
import { Icon } from "./Icons";

interface ExampleSectionProps {
  endpoint: MergedEndpoint;
}

interface CodeLine {
  number: number;
  value: string;
  type: LineDiffType | "changed";
}

function buildCodeLines(
  code: string,
  changedLines: Set<number>,
): CodeLine[] {
  return code.split("\n").map((value, index) => ({
    number: index + 1,
    value,
    type: changedLines.has(index + 1) ? "changed" : "same",
  }));
}

function DiffSummary({
  from,
  to,
}: {
  from: EnvironmentId;
  to: EnvironmentId;
}) {
  const fromLabel = ENVIRONMENTS.find((env) => env.id === from)?.shortLabel;
  const toLabel = ENVIRONMENTS.find((env) => env.id === to)?.shortLabel;
  return (
    <span>
      {fromLabel} → {toLabel}
    </span>
  );
}

function EnvironmentCode({
  environmentId,
  example,
  baseline,
}: {
  environmentId: EnvironmentId;
  example?: MergedExample["values"][EnvironmentId];
  baseline?: string;
}) {
  const environment = ENVIRONMENTS.find((env) => env.id === environmentId)!;
  const isBaseline = environmentId === "prod";
  const changedLines = useMemo(
    () =>
      example && baseline && !isBaseline
        ? changedLineNumbers(baseline, example.code)
        : new Set<number>(),
    [baseline, example, isBaseline],
  );
  const stats = useMemo(
    () =>
      example && baseline && !isBaseline
        ? countCodeChanges(baseline, example.code)
        : null,
    [baseline, example, isBaseline],
  );
  const lines = example ? buildCodeLines(example.code, changedLines) : [];

  return (
    <article className="code-card">
      <header className="code-card__head">
        <span className="code-card__env">
          <i style={{ backgroundColor: environment.accent }} />
          {environment.shortLabel}
        </span>
        <span className="code-card__meta">
          {isBaseline ? (
            <span className="baseline-chip">对照基准</span>
          ) : stats ? (
            <span className="line-stats">
              <b>+{stats.additions}</b>
              <em>−{stats.deletions}</em>
            </span>
          ) : null}
          <span className="language-chip">
            {example?.language || "text"}
          </span>
        </span>
      </header>
      {example ? (
        <div className="code-card__body">
          <pre aria-label={`${environment.label}示例代码`}>
            <code>
              {lines.map((line) => (
                <span
                  className={`code-line ${
                    line.type === "changed" ? "is-changed" : ""
                  }`}
                  key={line.number}
                >
                  <span className="code-line__number">{line.number}</span>
                  <span className="code-line__content">
                    {line.value || " "}
                  </span>
                </span>
              ))}
            </code>
          </pre>
        </div>
      ) : (
        <div className="code-card__missing">
          <Icon name="file" size={18} />
          此版本未提供示例
        </div>
      )}
    </article>
  );
}

export function ExampleSection({ endpoint }: ExampleSectionProps) {
  const [activeKey, setActiveKey] = useState(endpoint.examples[0]?.key ?? "");

  useEffect(() => {
    if (!endpoint.examples.some((example) => example.key === activeKey)) {
      setActiveKey(endpoint.examples[0]?.key ?? "");
    }
  }, [activeKey, endpoint.examples]);

  const example =
    endpoint.examples.find((item) => item.key === activeKey) ??
    endpoint.examples[0];
  const baseline = useMemo(() => {
    if (!example) return undefined;
    return (
      example.values.prod?.code ??
      example.values.staging?.code ??
      example.values.dev?.code
    );
  }, [example]);

  const sequentialStats = useMemo(
    () =>
      ENVIRONMENT_IDS.slice(1).map((to, index) => {
        const from = ENVIRONMENT_IDS[index];
        const fromValue = example?.values[from]?.code;
        const toValue = example?.values[to]?.code;
        if (fromValue === undefined || toValue === undefined) return null;
        return {
          from,
          to,
          ...countCodeChanges(fromValue, toValue),
        };
      }),
    [example],
  );

  return (
    <section className="content-section" id="examples">
      <header className="section-heading">
        <div className="section-heading__title">
          <span className="section-icon section-icon--code">
            <Icon name="code" size={16} />
          </span>
          <div>
            <h2>示例代码</h2>
            <p>围栏内容保持原样，仅按行标记差异</p>
          </div>
        </div>
        <span className="code-protection">
          <Icon name="lock" size={12} />
          代码块保护
        </span>
      </header>

      {example ? (
        <>
          <div className="example-toolbar">
            <div className="example-tabs" role="tablist">
              {endpoint.examples.map((item) => (
                <button
                  aria-selected={item.key === example.key}
                  className={item.key === example.key ? "is-active" : ""}
                  key={item.key}
                  onClick={() => setActiveKey(item.key)}
                  role="tab"
                  type="button"
                >
                  {item.label}
                  {item.changed ? <i /> : <Icon name="check" size={12} />}
                </button>
              ))}
            </div>
            <span
              className={`example-change-chip ${
                example.changed ? "is-changed" : ""
              }`}
            >
              {example.changed ? "示例修改" : "示例一致"}
            </span>
          </div>

          <div className="example-diff-strip">
            <span className="example-diff-strip__label">
              <Icon name="code" size={13} />
              逐版本差异
            </span>
            {sequentialStats.map((stats) =>
              stats ? (
                <span
                  className={`sequence-stat ${
                    stats.additions || stats.deletions ? "has-change" : ""
                  }`}
                  key={`${stats.from}-${stats.to}`}
                >
                  <DiffSummary from={stats.from} to={stats.to} />
                  <b>+{stats.additions}</b>
                  <em>−{stats.deletions}</em>
                </span>
              ) : null,
            )}
          </div>

          <div className="code-grid">
            {ENVIRONMENTS.map((environment) => (
              <EnvironmentCode
                baseline={baseline}
                environmentId={environment.id}
                example={example.values[environment.id]}
                key={environment.id}
              />
            ))}
          </div>

          <div className="code-footnote">
            <Icon name="shield" size={13} />
            <span>
              代码块内的 `#`、`-`、`&gt;`、`##` 等 Markdown
              符号均按纯文本保留，不参与文档结构解析。
            </span>
          </div>
        </>
      ) : (
        <div className="empty-section">
          <Icon name="code" size={20} />
          <p>该端点未提供代码示例</p>
        </div>
      )}
    </section>
  );
}
