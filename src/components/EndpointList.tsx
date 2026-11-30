import { useEffect, useRef } from "react";
import {
  ENVIRONMENT_IDS,
  type EnvironmentId,
  type MergedEndpoint,
  type MergedWorkspace,
} from "../types";
import { Icon } from "./Icons";

interface EndpointListProps {
  workspace: MergedWorkspace;
  selectedId: string;
  query: string;
  conflictsOnly: boolean;
  onQueryChange: (value: string) => void;
  onConflictsOnlyChange: (value: boolean) => void;
  onSelect: (id: string) => void;
}

function methodClass(method: string): string {
  return `method-badge method-badge--${method.toLowerCase()}`;
}

function endpointDifferenceCount(endpoint: MergedEndpoint): number {
  return (
    endpoint.conflicts.length +
    (endpoint.descriptionChanged ? 1 : 0) +
    endpoint.examples.filter((example) => example.changed).length
  );
}

function Availability({
  availableIn,
}: {
  availableIn: EnvironmentId[];
}) {
  return (
    <span
      className="availability-dots"
      title={`已对齐 ${availableIn.length}/3 个版本`}
    >
      {ENVIRONMENT_IDS.map((environment) => (
        <i
          className={availableIn.includes(environment) ? "is-present" : ""}
          key={environment}
        />
      ))}
    </span>
  );
}

export function EndpointList({
  workspace,
  selectedId,
  query,
  conflictsOnly,
  onQueryChange,
  onConflictsOnlyChange,
  onSelect,
}: EndpointListProps) {
  const searchRef = useRef<HTMLInputElement>(null);
  const normalizedQuery = query.trim().toLowerCase();
  const endpoints = workspace.endpoints.filter((endpoint) => {
    const matchesQuery =
      !normalizedQuery ||
      endpoint.path.toLowerCase().includes(normalizedQuery) ||
      endpoint.method.toLowerCase().includes(normalizedQuery) ||
      endpoint.title.toLowerCase().includes(normalizedQuery);
    const matchesFilter = !conflictsOnly || endpoint.conflicts.length > 0;
    return matchesQuery && matchesFilter;
  });
  const conflictEndpointCount = workspace.endpoints.filter(
    (endpoint) => endpoint.conflicts.length > 0,
  ).length;

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (
        event.key === "/" &&
        target.tagName !== "INPUT" &&
        target.tagName !== "TEXTAREA"
      ) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  return (
    <aside className="endpoint-panel">
      <div className="endpoint-panel__heading">
        <div>
          <span className="eyebrow">ENDPOINTS</span>
          <h2>端点目录</h2>
        </div>
        <span className="count-badge">{workspace.endpoints.length}</span>
      </div>

      <label className="search-field">
        <Icon name="search" size={16} />
        <input
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="搜索路径或方法"
          ref={searchRef}
          type="search"
          value={query}
        />
        {query ? (
          <button
            aria-label="清除搜索"
            className="search-field__clear"
            onClick={() => onQueryChange("")}
            type="button"
          >
            <Icon name="close" size={13} />
          </button>
        ) : (
          <kbd>/</kbd>
        )}
      </label>

      <div className="filter-tabs">
        <button
          className={!conflictsOnly ? "is-active" : ""}
          onClick={() => onConflictsOnlyChange(false)}
          type="button"
        >
          全部
          <span>{workspace.endpoints.length}</span>
        </button>
        <button
          className={conflictsOnly ? "is-active" : ""}
          onClick={() => onConflictsOnlyChange(true)}
          type="button"
        >
          有冲突
          <span>{conflictEndpointCount}</span>
        </button>
      </div>

      <div className="endpoint-list">
        {endpoints.map((endpoint) => {
          const differences = endpointDifferenceCount(endpoint);
          return (
            <button
              className={`endpoint-item ${
                selectedId === endpoint.id ? "is-selected" : ""
              }`}
              key={endpoint.id}
              onClick={() => onSelect(endpoint.id)}
              type="button"
            >
              <span className="endpoint-item__topline">
                <span className={methodClass(endpoint.method)}>
                  {endpoint.method}
                </span>
                <Availability availableIn={endpoint.availableIn} />
              </span>
              <span className="endpoint-item__path">{endpoint.path}</span>
              <span className="endpoint-item__meta">
                <span>{endpoint.title}</span>
                {differences > 0 ? (
                  <span
                    className={`difference-count ${
                      endpoint.conflicts.length ? "has-conflict" : ""
                    }`}
                  >
                    {endpoint.conflicts.length ? (
                      <Icon name="conflict" size={12} />
                    ) : (
                      <Icon name="code" size={12} />
                    )}
                    {differences}
                  </span>
                ) : (
                  <span className="difference-count is-clean">
                    <Icon name="check" size={12} />
                  </span>
                )}
              </span>
            </button>
          );
        })}

        {endpoints.length === 0 ? (
          <div className="empty-list">
            <Icon name="search" size={20} />
            <p>没有匹配的端点</p>
            <button
              onClick={() => {
                onQueryChange("");
                onConflictsOnlyChange(false);
              }}
              type="button"
            >
              清除筛选
            </button>
          </div>
        ) : null}
      </div>

      <div className="local-note">
        <span className="local-note__icon">
          <Icon name="shield" size={15} />
        </span>
        <div>
          <strong>浏览器本地处理</strong>
          <p>文档不会上传至服务器</p>
        </div>
      </div>
    </aside>
  );
}
