import { useRef, useState } from "react";
import { useChallenge } from "./state/store";
import { RulePanel } from "./components/RulePanel";
import { SamplePanel } from "./components/SamplePanel";

export default function App() {
  const { state, update, result, reset, importJson, exportJson } = useChallenge();
  const fileRef = useRef<HTMLInputElement>(null);
  const [ioMessage, setIoMessage] = useState<string | null>(null);

  const summary = { match: 0, mismatch: 0, error: 0 };
  for (const st of result.sampleStatuses.values()) summary[st.kind]++;

  const onExport = () => {
    const blob = new Blob([exportJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "challenge.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const onImportFile = async (file: File) => {
    const err = importJson(await file.text());
    setIoMessage(err);
  };

  return (
    <div className="app">
      <header className="app-header">
        <h1>规则样例挑战台</h1>
        <span className="subtitle">纯本地运行 · 数据仅保存在浏览器</span>
        <div className="header-actions">
          <label>
            边界阈值 ε
            <input
              type="number"
              step="any"
              className="epsilon-input"
              value={state.epsilon}
              onChange={(e) =>
                update({ epsilon: Number(e.target.value) || 0 })
              }
            />
          </label>
          <button onClick={onExport}>导出 JSON</button>
          <button onClick={() => fileRef.current?.click()}>导入 JSON</button>
          <button
            className="danger"
            onClick={() => {
              if (confirm("确定重置为内置示例？当前修改将丢失。")) reset();
            }}
          >
            重置示例
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onImportFile(f);
              e.target.value = "";
            }}
          />
        </div>
      </header>

      {ioMessage && (
        <div className="banner banner-error" onClick={() => setIoMessage(null)}>
          {ioMessage}（点击关闭）
        </div>
      )}

      {result.cycle && (
        <div className="banner banner-cycle">
          ⛔ 检测到循环依赖，相关规则已停止计算：
          <strong>{result.cycle.path.join(" → ")}</strong>
          。请修复后，所有样例状态会自动重新计算。
        </div>
      )}

      {result.uncovered.length > 0 && (
        <div className="banner banner-uncovered">
          <strong>⚠ {result.uncovered.length} 个规则分支未被任何样例覆盖：</strong>
          <ul>
            {result.uncovered.map((u, i) => (
              <li key={i}>
                规则 <code>{u.ruleName}</code> 的条件「{u.label}」
                {u.branch === "then" ? "成立" : "不成立"}分支没有样例走到
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="summary">
        样例统计：
        <span className="badge ok">符合 {summary.match}</span>
        <span className="badge bad">不符 {summary.mismatch}</span>
        <span className="badge error">错误 {summary.error}</span>
        <span className="hint">（编辑规则或样例后即时重新运行）</span>
      </div>

      <main className="layout">
        <RulePanel
          rules={state.rules}
          issues={result.ruleIssues}
          coverage={result.coverage}
          targetRule={state.targetRule}
          onChange={(rules) => update({ rules })}
          onSetTarget={(name) => update({ targetRule: name })}
        />
        <SamplePanel
          samples={state.samples}
          statuses={result.sampleStatuses}
          onChange={(samples) => update({ samples })}
        />
      </main>
    </div>
  );
}
