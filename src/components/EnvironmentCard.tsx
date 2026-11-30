import { useRef } from "react";
import {
  ENVIRONMENTS,
  type EnvironmentDefinition,
  type EnvironmentId,
  type EnvironmentSnapshot,
} from "../types";
import { Icon } from "./Icons";

interface EnvironmentCardProps {
  definition: EnvironmentDefinition;
  snapshot?: EnvironmentSnapshot;
  onImport: (environment: EnvironmentId, file: File) => void;
}

function formatTime(value?: string): string {
  if (!value) return "尚未载入";
  const date = new Date(value);
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function EnvironmentCard({
  definition,
  snapshot,
  onImport,
}: EnvironmentCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const endpointCount = snapshot?.document.endpoints.length ?? 0;
  const initial = ENVIRONMENTS.findIndex(
    (environment) => environment.id === definition.id,
  );

  return (
    <article
      className="environment-card"
      style={{ "--env-accent": definition.accent } as React.CSSProperties}
    >
      <div className="environment-card__top">
        <span className="environment-card__mark">
          {String.fromCharCode(65 + initial)}
        </span>
        <div className="environment-card__identity">
          <div className="environment-card__name-row">
            <h3>{definition.label}</h3>
            <span className="status-chip">
              <i />
              已载入
            </span>
          </div>
          <span className="environment-card__english">
            {definition.english}
          </span>
        </div>
        <button
          aria-label={`导入${definition.label}文档`}
          className="icon-button environment-card__upload"
          onClick={() => inputRef.current?.click()}
          title="导入本地 Markdown"
          type="button"
        >
          <Icon name="upload" size={16} />
        </button>
        <input
          ref={inputRef}
          accept=".md,.markdown,.txt,text/markdown,text/plain"
          className="visually-hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onImport(definition.id, file);
            event.target.value = "";
          }}
          type="file"
        />
      </div>

      <div className="environment-card__stats">
        <div>
          <strong>{endpointCount}</strong>
          <span>个端点</span>
        </div>
        <span className="environment-card__divider" />
        <div className="environment-card__file">
          <span>
            <Icon name="file" size={13} />
            {snapshot?.fileName ?? "等待本地文档"}
          </span>
          <small>{formatTime(snapshot?.loadedAt)}</small>
        </div>
      </div>
    </article>
  );
}
