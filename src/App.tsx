import { useEffect, useMemo, useState } from "react";
import developmentRaw from "./data/development.md?raw";
import productionRaw from "./data/production.md?raw";
import stagingRaw from "./data/staging.md?raw";
import { AppHeader } from "./components/AppHeader";
import { ConflictPanel } from "./components/ConflictPanel";
import { DetailPanel } from "./components/DetailPanel";
import { EndpointList } from "./components/EndpointList";
import { EnvironmentCard } from "./components/EnvironmentCard";
import { Hero } from "./components/Hero";
import { Icon } from "./components/Icons";
import { buildMergedMarkdown } from "./lib/exportMarkdown";
import { mergeDocuments } from "./lib/mergeDocuments";
import { parseDocument } from "./lib/parseDocument";
import {
  ENVIRONMENTS,
  type EnvironmentId,
  type EnvironmentSnapshot,
} from "./types";

const STORAGE_KEY = "spectra-api-docs-v1";

const SAMPLE_FILES: Record<
  EnvironmentId,
  { raw: string; fileName: string }
> = {
  dev: { raw: developmentRaw, fileName: "development.md" },
  staging: { raw: stagingRaw, fileName: "staging.md" },
  prod: { raw: productionRaw, fileName: "production.md" },
};

type SnapshotMap = Record<EnvironmentId, EnvironmentSnapshot>;

interface ToastState {
  message: string;
  tone: "success" | "warning";
}

function makeSnapshot(
  environment: EnvironmentId,
  raw: string,
  fileName: string,
  loadedAt = new Date().toISOString(),
): EnvironmentSnapshot {
  return {
    id: environment,
    fileName,
    raw,
    loadedAt,
    document: parseDocument(raw),
  };
}

function loadInitialSnapshots(): SnapshotMap {
  const fallback = Object.fromEntries(
    ENVIRONMENTS.map((environment) => {
      const sample = SAMPLE_FILES[environment.id];
      return [
        environment.id,
        makeSnapshot(environment.id, sample.raw, sample.fileName),
      ];
    }),
  ) as SnapshotMap;

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return fallback;
    const parsed = JSON.parse(stored) as Partial<
      Record<EnvironmentId, { raw: string; fileName: string; loadedAt: string }>
    >;
    return Object.fromEntries(
      ENVIRONMENTS.map((environment) => {
        const item = parsed[environment.id];
        if (!item?.raw) return [environment.id, fallback[environment.id]];
        return [
          environment.id,
          makeSnapshot(
            environment.id,
            item.raw,
            item.fileName || `${environment.id}.md`,
            item.loadedAt || new Date().toISOString(),
          ),
        ];
      }),
    ) as SnapshotMap;
  } catch {
    return fallback;
  }
}

function freshSamples(): SnapshotMap {
  return Object.fromEntries(
    ENVIRONMENTS.map((environment) => {
      const sample = SAMPLE_FILES[environment.id];
      return [
        environment.id,
        makeSnapshot(environment.id, sample.raw, sample.fileName),
      ];
    }),
  ) as SnapshotMap;
}

export default function App() {
  const [snapshots, setSnapshots] = useState<SnapshotMap>(loadInitialSnapshots);
  const [selectedId, setSelectedId] = useState("GET /v1/users");
  const [query, setQuery] = useState("");
  const [conflictsOnly, setConflictsOnly] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const workspace = useMemo(() => mergeDocuments(snapshots), [snapshots]);
  const selectedEndpoint = workspace.endpoints.find(
    (endpoint) => endpoint.id === selectedId,
  );

  useEffect(() => {
    if (
      workspace.endpoints.length &&
      !workspace.endpoints.some((endpoint) => endpoint.id === selectedId)
    ) {
      setSelectedId(workspace.endpoints[0].id);
    }
  }, [selectedId, workspace.endpoints]);

  useEffect(() => {
    try {
      const payload = Object.fromEntries(
        ENVIRONMENTS.map((environment) => {
          const snapshot = snapshots[environment.id];
          return [
            environment.id,
            {
              raw: snapshot.raw,
              fileName: snapshot.fileName,
              loadedAt: snapshot.loadedAt,
            },
          ];
        }),
      );
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Local persistence can be unavailable in private or restricted contexts.
    }
  }, [snapshots]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const handleImport = async (environment: EnvironmentId, file: File) => {
    if (file.size > 2_000_000) {
      setToast({
        message: "文档超过 2 MB，请拆分后再导入。",
        tone: "warning",
      });
      return;
    }
    try {
      const raw = await file.text();
      const document = parseDocument(raw);
      setSnapshots((current) => ({
        ...current,
        [environment]: makeSnapshot(
          environment,
          raw,
          file.name,
          new Date().toISOString(),
        ),
      }));
      setToast({
        message: document.endpoints.length
          ? `已载入 ${file.name}，识别到 ${document.endpoints.length} 个端点。`
          : `${file.name} 已载入，但未识别到端点标题。`,
        tone: document.endpoints.length ? "success" : "warning",
      });
    } catch {
      setToast({ message: "读取文件失败，请检查文件编码。", tone: "warning" });
    }
  };

  const handleReset = () => {
    setSnapshots(freshSamples());
    setSelectedId("GET /v1/users");
    setQuery("");
    setConflictsOnly(false);
    setToast({ message: "已恢复三套本地示例文档。", tone: "success" });
  };

  const handleExport = () => {
    const markdown = buildMergedMarkdown(workspace, snapshots);
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "northwind-users-merged.md";
    anchor.click();
    URL.revokeObjectURL(url);
    setToast({ message: "合并稿已生成并下载。", tone: "success" });
  };

  const handleCopyPath = async (path: string) => {
    try {
      await navigator.clipboard.writeText(path);
      setToast({ message: "端点路径已复制。", tone: "success" });
    } catch {
      setToast({ message: "浏览器未允许访问剪贴板。", tone: "warning" });
    }
  };

  return (
    <div className="app-shell">
      <AppHeader onExport={handleExport} onReset={handleReset} />

      <main className="page-shell">
        <Hero
          endpointCount={workspace.endpoints.length}
          loadedCount={Object.values(snapshots).filter((snapshot) => snapshot).length}
          summary={workspace.summary}
        />

        <section aria-label="版本文档来源" className="environment-grid">
          {ENVIRONMENTS.map((environment) => (
            <EnvironmentCard
              definition={environment}
              key={environment.id}
              onImport={handleImport}
              snapshot={snapshots[environment.id]}
            />
          ))}
        </section>

        <div className="workspace-grid">
          <EndpointList
            conflictsOnly={conflictsOnly}
            onConflictsOnlyChange={setConflictsOnly}
            onQueryChange={setQuery}
            onSelect={setSelectedId}
            query={query}
            selectedId={selectedId}
            workspace={workspace}
          />
          <DetailPanel
            endpoint={selectedEndpoint}
            onCopyPath={handleCopyPath}
          />
          <ConflictPanel endpoint={selectedEndpoint} workspace={workspace} />
        </div>

        <footer className="app-footer">
          <span>
            <Icon name="shield" size={12} />
            所有解析与对比均在当前浏览器完成
          </span>
          <span>Markdown fence-aware parser · v1.0</span>
        </footer>
      </main>

      {toast ? (
        <div className={`toast toast--${toast.tone}`} role="status">
          <span>
            <Icon
              name={toast.tone === "success" ? "check" : "conflict"}
              size={15}
            />
          </span>
          {toast.message}
        </div>
      ) : null}
    </div>
  );
}
