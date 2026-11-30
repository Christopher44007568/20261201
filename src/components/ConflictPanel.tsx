import {
  ENVIRONMENTS,
  type MergeConflict,
  type MergedEndpoint,
  type MergedWorkspace,
} from "../types";
import { Icon } from "./Icons";

interface ConflictPanelProps {
  endpoint?: MergedEndpoint;
  workspace: MergedWorkspace;
}

const priority: Record<MergeConflict["kind"], number> = {
  "parameter-type": 0,
  "parameter-description": 1,
  "parameter-required": 2,
};

function ConflictCard({ conflict }: { conflict: MergeConflict }) {
  const isType = conflict.kind === "parameter-type";
  const isDescription = conflict.kind === "parameter-description";

  return (
    <article className={`conflict-card conflict-card--${conflict.kind}`}>
      <header>
        <span className="conflict-card__kind">
          <Icon name="conflict" size={12} />
          {isType ? "类型" : isDescription ? "说明" : "必填"}
        </span>
        <code>{conflict.parameterName}</code>
      </header>
      <h3>{conflict.title}</h3>
      <div className="conflict-values">
        {conflict.values.map(({ environment: environmentId, value }) => {
          const environment = ENVIRONMENTS.find(
            (item) => item.id === environmentId,
          )!;
          return (
            <div className="conflict-value" key={environmentId}>
              <span>
                <i style={{ backgroundColor: environment.accent }} />
                {environment.shortLabel}
              </span>
              {isType ? (
                <code>{value || "未声明"}</code>
              ) : (
                <p>{value || "未提供说明"}</p>
              )}
            </div>
          );
        })}
      </div>
      <footer>
        <Icon name="conflict" size={11} />
        独立冲突 · 需人工确认
      </footer>
    </article>
  );
}

export function ConflictPanel({ endpoint, workspace }: ConflictPanelProps) {
  const conflicts = [...(endpoint?.conflicts ?? [])].sort(
    (left, right) => priority[left.kind] - priority[right.kind],
  );

  return (
    <aside className="conflict-panel">
      <header className="conflict-panel__heading">
        <div>
          <span className="eyebrow">REVIEW</span>
          <h2>冲突审阅</h2>
        </div>
        <span
          className={`conflict-total ${
            endpoint?.conflicts.length ? "has-conflict" : ""
          }`}
        >
          {endpoint?.conflicts.length ?? 0}
        </span>
      </header>

      <div className="conflict-scope">
        <span>当前端点</span>
        <code>{endpoint?.method ?? "—"}</code>
        <p>{endpoint?.path ?? "请选择一个端点"}</p>
      </div>

      <div className="conflict-summary">
        <div>
          <strong>{workspace.summary.typeConflicts}</strong>
          <span>类型冲突</span>
        </div>
        <div>
          <strong>{workspace.summary.descriptionConflicts}</strong>
          <span>说明冲突</span>
        </div>
        <div>
          <strong>{workspace.summary.totalConflicts}</strong>
          <span>全部冲突</span>
        </div>
      </div>

      <div className="conflict-list">
        {conflicts.length ? (
          conflicts.map((conflict) => (
            <ConflictCard conflict={conflict} key={conflict.id} />
          ))
        ) : (
          <div className="conflict-empty">
            <span>
              <Icon name="check" size={21} />
            </span>
            <h3>没有参数冲突</h3>
            <p>当前端点的字段类型、说明与必填规则已对齐。</p>
          </div>
        )}
      </div>

      <div className="conflict-panel__foot">
        <Icon name="spark" size={13} />
        <span>每个字段变化只生成一条独立冲突</span>
      </div>
    </aside>
  );
}
