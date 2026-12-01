import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  CloudOff,
  Command,
  GitBranch,
  Play,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { ColumnRule, Dataset, RuleRef, SavedSnapshot } from "./types";
import { builtinDatasets, getDefaultRules, makeRulesForDataset, orderDataset } from "./data/samples";
import { parseCsv } from "./lib/csv";
import { clearSnapshot, formatTimestamp, makeSnapshot, readSnapshot, writeSnapshot } from "./lib/storage";
import { validateDataset } from "./lib/validator";
import { DatasetSidebar } from "./components/DatasetSidebar";
import { DiagnosticsPanel } from "./components/DiagnosticsPanel";
import { RuleEditor } from "./components/RuleEditor";
import { DataTable } from "./components/DataTable";

interface FocusTarget extends RuleRef {
  token: number;
}

interface Notice {
  id: number;
  message: string;
  tone: "success" | "neutral" | "error";
}

function initialWorkspace(): {
  dataset: Dataset;
  rules: ColumnRule[];
  snapshot: SavedSnapshot | null;
  dirty: boolean;
} {
  const saved = readSnapshot();
  if (saved) {
    return {
      dataset: saved.dataset,
      rules: saved.rules,
      snapshot: saved,
      dirty: false,
    };
  }
  return {
    dataset: orderDataset,
    rules: getDefaultRules(orderDataset.id),
    snapshot: null,
    dirty: true,
  };
}

export function App() {
  const [initial] = useState(initialWorkspace);
  const [dataset, setDataset] = useState<Dataset>(initial.dataset);
  const [rules, setRules] = useState<ColumnRule[]>(initial.rules);
  const [datasets, setDatasets] = useState<Dataset[]>(() => {
    const merged = [...builtinDatasets];
    if (!initial.dataset.builtin) merged.unshift(initial.dataset);
    return merged;
  });
  const [snapshot, setSnapshot] = useState<SavedSnapshot | null>(initial.snapshot);
  const [dirty, setDirty] = useState(initial.dirty);
  const [selectedColumn, setSelectedColumn] = useState(initial.dataset.columns[2] ?? initial.dataset.columns[0]);
  const [focusTarget, setFocusTarget] = useState<FocusTarget | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [runPulse, setRunPulse] = useState(0);

  const result = useMemo(() => validateDataset(dataset, rules), [dataset, rules]);

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  useEffect(() => {
    document.title = `${dataset.name} · 栅格约束沙盒`;
  }, [dataset.name]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const flashNotice = (message: string, tone: Notice["tone"] = "neutral") => {
    setNotice({ id: Date.now(), message, tone });
  };

  const updateRule = (column: string, updater: (rule: ColumnRule) => ColumnRule) => {
    setRules((current) =>
      current.map((rule) => rule.column === column ? updater(rule) : rule),
    );
    setDirty(true);
  };

  const locate = (ref: RuleRef) => {
    setSelectedColumn(ref.column);
    setFocusTarget({ ...ref, token: Date.now() });
  };

  const selectDataset = (nextDataset: Dataset) => {
    if (nextDataset.id === dataset.id) return;
    const savedRules = snapshot?.datasetId === nextDataset.id ? snapshot.rules : null;
    const nextRules = savedRules ? structuredClone(savedRules) : getDefaultRules(nextDataset.id);
    setDataset(nextDataset);
    setRules(nextRules);
    setSelectedColumn(nextDataset.columns[2] ?? nextDataset.columns[0]);
    setFocusTarget(null);
    setDirty(!savedRules);
    flashNotice(`已切换到「${nextDataset.name}」`);
  };

  const importFile = async (file: File) => {
    try {
      const text = await file.text();
      const imported = parseCsv(text, file.name.replace(/\.csv$/i, ""));
      setDatasets((current) => [imported, ...current.filter((item) => item.id !== imported.id)]);
      setDataset(imported);
      setRules(makeRulesForDataset(imported));
      setSelectedColumn(imported.columns[0]);
      setFocusTarget(null);
      setDirty(true);
      flashNotice(`已读取 ${imported.rows.length} 行本地数据`, "success");
    } catch (error) {
      flashNotice(error instanceof Error ? error.message : "CSV 读取失败", "error");
    }
  };

  const saveRules = () => {
    const nextSnapshot = makeSnapshot(dataset, rules);
    writeSnapshot(nextSnapshot);
    setSnapshot(nextSnapshot);
    setDirty(false);
    flashNotice(`规则已保存 · RUN-${nextSnapshot.fingerprint}`, "success");
  };

  const resetRules = () => {
    const defaults = getDefaultRules(dataset.id);
    setRules(defaults.length ? defaults : makeRulesForDataset(dataset));
    setFocusTarget(null);
    setDirty(true);
    flashNotice("已恢复内置规则，尚未保存");
  };

  const clearSaved = () => {
    clearSnapshot();
    setSnapshot(null);
    setDirty(true);
    flashNotice("本地快照已清除");
  };

  const rerun = () => {
    setRunPulse((value) => value + 1);
    flashNotice(
      result.errorCount > 0
        ? `重新检查完成 · ${result.errorCount} 项问题`
        : "重新检查完成 · 全部通过",
      result.errorCount > 0 ? "error" : "success",
    );
  };

  const cycles = result.diagnostics.filter((item) => item.kind === "cycle").length;
  const structureProblems = result.diagnostics.filter((item) => item.source === "structure").length;
  const savedMatches = snapshot?.fingerprint === result.fingerprint;

  return (
    <div className="app-shell" data-run={runPulse}>
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark">
            <i /><i /><i /><i />
          </span>
          <span className="brand-name">
            <strong>栅格</strong>
            <small>SCHEMA SANDBOX</small>
          </span>
          <span className="brand-version">01</span>
        </div>

        <div className="header-context">
          <span className="header-context__label">LOCAL CONSTRAINT LAB</span>
          <span className="header-divider" />
          <span className="header-context__hint">字段契约 · CSV 测试 · 离线优先</span>
        </div>

        <div className="header-actions">
          <span className={`network-pill ${online ? "" : "network-pill--offline"}`}>
            {online ? <ShieldCheck size={14} /> : <CloudOff size={14} />}
            {online ? "本地模式 · 0 请求" : "离线运行"}
          </span>
          <button type="button" className="header-button" onClick={resetRules}>
            <RotateCcw size={15} />
            恢复默认
          </button>
          <button type="button" className="save-button" onClick={saveRules}>
            <Save size={15} />
            保存规则
            {dirty && <span className="unsaved-dot" />}
          </button>
        </div>
      </header>

      <div className="app-body">
        <DatasetSidebar
          datasets={datasets}
          activeId={dataset.id}
          online={online}
          dirty={dirty}
          snapshot={snapshot}
          onSelect={selectDataset}
          onImport={importFile}
          onClearSnapshot={clearSaved}
        />

        <main className="main-workspace">
          <section className="workspace-intro">
            <div className="intro-copy">
              <div className="breadcrumb">
                <span>工作区</span>
                <ArrowRight size={12} />
                <span>{dataset.builtin ? "内置样例" : "本地导入"}</span>
                <span className="breadcrumb-status">
                  <i className={dirty ? "status-dot status-dot--dirty" : "status-dot"} />
                  {dirty ? "未保存" : "快照已同步"}
                </span>
              </div>
              <div className="title-line">
                <h1>{dataset.name}</h1>
                <span className="dataset-tag">{dataset.columns.length} 字段</span>
                {cycles > 0 && <span className="alert-tag"><GitBranch size={13} /> 依赖环</span>}
              </div>
              <p>{dataset.description} · 修改任一规则都会立即重新检查全部单元格。</p>
            </div>

            <div className="intro-run">
              <div className="run-summary">
                <div>
                  <span className="summary-label"><CircleAlert size={13} /> 问题</span>
                  <strong className={result.errorCount > 0 ? "summary-value summary-value--error" : ""}>
                    {result.errorCount}
                  </strong>
                </div>
                <div>
                  <span className="summary-label"><GitBranch size={13} /> 规则环</span>
                  <strong>{cycles}</strong>
                </div>
                <div>
                  <span className="summary-label"><CheckCircle2 size={13} /> 通过行</span>
                  <strong>{result.validRows}<em>/{dataset.rows.length}</em></strong>
                </div>
              </div>
              <button type="button" className="run-button" onClick={rerun}>
                <Play size={15} fill="currentColor" />
                运行测试
              </button>
            </div>
          </section>

          <div className={`workspace-grid ${runPulse ? "workspace-grid--pulse" : ""}`} key={`grid-${runPulse}`}>
            <RuleEditor
              dataset={dataset}
              rules={rules}
              result={result}
              selectedColumn={selectedColumn}
              focusTarget={focusTarget}
              onSelectColumn={setSelectedColumn}
              onUpdateRule={updateRule}
              onLocate={locate}
            />
            <DiagnosticsPanel
              dataset={dataset}
              result={result}
              savedFingerprint={snapshot?.fingerprint ?? null}
              onLocate={locate}
            />
          </div>

          <DataTable dataset={dataset} rules={rules} result={result} onLocate={locate} />

          <footer className="app-footer">
            <span><Command size={13} /> 栅格约束沙盒 · 本地优先</span>
            <span className="footer-middle">
              <Sparkles size={12} />
              {structureProblems > 0 ? `${structureProblems} 项规则结构问题` : "规则结构健康"}
            </span>
            <span>{savedMatches ? `快照 ${formatTimestamp(snapshot?.savedAt ?? "")} 可复现` : "保存规则以固定当前测试结果"}</span>
          </footer>
        </main>
      </div>

      {notice && (
        <div className={`toast toast--${notice.tone}`} key={notice.id}>
          {notice.tone === "success" ? <CheckCircle2 size={16} /> : notice.tone === "error" ? <CircleAlert size={16} /> : <Command size={16} />}
          {notice.message}
        </div>
      )}
    </div>
  );
}
