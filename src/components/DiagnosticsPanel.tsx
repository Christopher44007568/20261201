import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  Copy,
  GitBranch,
  Link2,
  Radio,
  ShieldAlert,
  Sparkles,
  Unplug,
} from "lucide-react";
import type {
  ConstraintKind,
  Dataset,
  Diagnostic,
  RuleRef,
  ValidationResult,
} from "../types";
import { columnLabel } from "../lib/labels";

interface DiagnosticsPanelProps {
  dataset: Dataset;
  result: ValidationResult;
  savedFingerprint: string | null;
  onLocate: (ref: RuleRef) => void;
}

type Filter = "all" | "structure" | "data";

const constraintNames: Record<ConstraintKind, string> = {
  type: "类型规则",
  required: "必填规则",
  range: "范围规则",
  pattern: "正则规则",
  unique: "唯一性规则",
  dependency: "依赖规则",
};

function DiagnosticIcon({ kind }: { kind: Diagnostic["kind"] }) {
  if (kind === "cycle") return <GitBranch size={17} />;
  if (kind === "reference") return <Unplug size={17} />;
  if (kind === "conflict") return <ShieldAlert size={17} />;
  if (kind === "invalid") return <CircleAlert size={17} />;
  if (kind === "duplicate") return <Copy size={17} />;
  return <AlertTriangle size={17} />;
}

export function DiagnosticsPanel({
  dataset,
  result,
  savedFingerprint,
  onLocate,
}: DiagnosticsPanelProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const [copied, setCopied] = useState(false);

  const filtered = useMemo(() => {
    if (filter === "all") return result.diagnostics;
    return result.diagnostics.filter((diagnostic) => diagnostic.source === filter);
  }, [filter, result.diagnostics]);

  const structureCount = result.diagnostics.filter((item) => item.source === "structure").length;
  const dataCount = result.diagnostics.filter((item) => item.source === "data").length;
  const cycleCount = result.diagnostics.filter((item) => item.kind === "cycle").length;
  const health = dataset.rows.length === 0 ? 100 : Math.round((result.validRows / dataset.rows.length) * 100);

  const copyFingerprint = async () => {
    try {
      await navigator.clipboard.writeText(result.fingerprint);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <aside className="diagnostics-card">
      <div className="section-heading section-heading--compact">
        <div>
          <div className="eyebrow">LIVE VALIDATION</div>
          <h2>实时诊断</h2>
        </div>
        <span className="live-pill"><Radio size={12} /> 自动运行</span>
      </div>

      <div className={`health-card ${result.errorCount === 0 ? "health-card--pass" : ""}`}>
        <div
          className="health-ring"
          style={{ "--health": `${health * 3.6}deg`, "--ring-color": cycleCount ? "#e9a17d" : "#8dbb8b" } as React.CSSProperties}
        >
          <div>
            <strong>{health}</strong>
            <span>%</span>
          </div>
        </div>
        <div className="health-copy">
          <span className="health-label">数据通过率</span>
          <strong>{result.validRows} / {dataset.rows.length} 行通过</strong>
          <span>{cycleCount > 0 ? "依赖环阻断部分检查" : result.errorCount === 0 ? "所有约束均已满足" : "下方规则需要处理"}</span>
        </div>
        {cycleCount > 0 ? <GitBranch className="health-symbol" size={44} /> : <Sparkles className="health-symbol" size={44} />}
      </div>

      <div className="diagnostic-stats">
        <div><span>结构问题</span><strong>{structureCount}</strong></div>
        <div><span>数据违规</span><strong>{dataCount}</strong></div>
        <div><span>检查单元</span><strong>{result.checkedCells}</strong></div>
      </div>

      {cycleCount > 0 && (
        <div className="cycle-banner">
          <GitBranch size={19} />
          <div>
            <strong>发现 {cycleCount} 个规则依赖环</strong>
            <span>环内数据检查已暂停，请按诊断定位断开循环。</span>
          </div>
        </div>
      )}

      <div className="filter-tabs" role="tablist" aria-label="诊断筛选">
        {([
          ["all", "全部", result.diagnostics.length],
          ["structure", "规则", structureCount],
          ["data", "数据", dataCount],
        ] as const).map(([value, label, count]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={filter === value}
            className={filter === value ? "filter-tab filter-tab--active" : "filter-tab"}
            onClick={() => setFilter(value)}
          >
            {label}<span>{count}</span>
          </button>
        ))}
      </div>

      <div className="diagnostic-list">
        {filtered.length === 0 ? (
          <div className="diagnostic-empty">
            {result.diagnostics.length === 0 ? <CheckCircle2 size={34} /> : <CheckCircle2 size={30} />}
            <strong>{result.diagnostics.length === 0 ? "所有规则通过" : "此分类暂无问题"}</strong>
            <span>{result.diagnostics.length === 0 ? "当前数据与字段约束完全兼容。" : "切换筛选查看其他诊断。"}</span>
          </div>
        ) : (
          filtered.map((diagnostic) => (
            <article
              className={`diagnostic-item diagnostic-item--${diagnostic.kind}`}
              key={diagnostic.id}
            >
              <div className="diagnostic-top">
                <span className={`severity-icon severity-icon--${diagnostic.source}`}>
                  <DiagnosticIcon kind={diagnostic.kind} />
                </span>
                <div>
                  <strong>{diagnostic.title}</strong>
                  <span className="source-label">
                    {diagnostic.source === "structure" ? "规则诊断" : "数据诊断"}
                    {diagnostic.rowIndexes?.length ? ` · ${diagnostic.rowIndexes.length} 行` : ""}
                  </span>
                </div>
              </div>
              {diagnostic.detail && <p>{diagnostic.detail}</p>}
              {diagnostic.cycle && (
                <div className="cycle-path">
                  {diagnostic.cycle.map((column, index) => (
                    <span key={`${column}-${index}`}>
                      {index > 0 && <ArrowRight size={12} />}
                      <code>{column}</code>
                    </span>
                  ))}
                </div>
              )}
              <div className="diagnostic-refs">
                {diagnostic.refs.map((ref) => (
                  <button
                    type="button"
                    key={`${ref.column}-${ref.constraint}-${ref.dependencyId ?? ""}`}
                    onClick={() => onLocate(ref)}
                  >
                    <Link2 size={11} />
                    {columnLabel(ref.column)}
                    <span>·</span>
                    {constraintNames[ref.constraint]}
                  </button>
                ))}
              </div>
            </article>
          ))
        )}
      </div>

      <div className="run-stamp">
        <div>
          <span>确定性结果指纹</span>
          <button type="button" className="fingerprint" onClick={copyFingerprint} title="复制结果指纹">
            RUN-{result.fingerprint}
          </button>
          {savedFingerprint && (
            <span className={savedFingerprint === result.fingerprint ? "saved-match" : "saved-match saved-match--stale"}>
              {savedFingerprint === result.fingerprint ? "与保存快照一致" : "有未保存修改"}
            </span>
          )}
        </div>
        <span className="copy-confirm">{copied ? "已复制" : "点击复制"}</span>
      </div>
    </aside>
  );
}
