import { useRef } from "react";
import {
  Database,
  FileUp,
  HardDrive,
  Layers3,
  LockKeyhole,
  MoreHorizontal,
  ShieldCheck,
  WifiOff,
} from "lucide-react";
import type { Dataset, SavedSnapshot } from "../types";
import { datasetMonogram } from "../lib/labels";
import { formatTimestamp } from "../lib/storage";

interface DatasetSidebarProps {
  datasets: Dataset[];
  activeId: string;
  online: boolean;
  dirty: boolean;
  snapshot: SavedSnapshot | null;
  onSelect: (dataset: Dataset) => void;
  onImport: (file: File) => void;
  onClearSnapshot: () => void;
}

export function DatasetSidebar({
  datasets,
  activeId,
  online,
  dirty,
  snapshot,
  onSelect,
  onImport,
  onClearSnapshot,
}: DatasetSidebarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const sortedDatasets = [...datasets].sort((a, b) => Number(a.builtin) - Number(b.builtin));

  return (
    <aside className="dataset-sidebar">
      <div className="sidebar-heading">
        <div>
          <span className="eyebrow eyebrow--light">WORKSPACE</span>
          <h2>数据集</h2>
        </div>
        <button
          type="button"
          className="sidebar-icon-button"
          onClick={() => inputRef.current?.click()}
          title="导入本地 CSV"
          aria-label="导入本地 CSV"
        >
          <FileUp size={16} />
        </button>
        <input
          ref={inputRef}
          className="visually-hidden"
          type="file"
          accept=".csv,text/csv"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onImport(file);
            event.target.value = "";
          }}
        />
      </div>

      <div className="dataset-list">
        {sortedDatasets.map((dataset) => {
          const active = dataset.id === activeId;
          return (
            <button
              type="button"
              onClick={() => onSelect(dataset)}
              key={dataset.id}
              className={`dataset-item ${active ? "dataset-item--active" : ""}`}
            >
              <span className="dataset-mark" style={{ "--mark": dataset.accent ?? "#d96843" } as React.CSSProperties}>
                {datasetMonogram(dataset.name)}
              </span>
              <span className="dataset-info">
                <strong>{dataset.name}</strong>
                <small>{dataset.description}</small>
                <span className="dataset-meta">
                  {dataset.rows.length} 行 <i /> {dataset.columns.length} 列
                  {!dataset.builtin && <em>本地导入</em>}
                </span>
              </span>
              {active && <span className="active-dot" />}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        className="import-dropzone"
        onClick={() => inputRef.current?.click()}
      >
        <FileUp size={18} />
        <span>
          <strong>导入 CSV</strong>
          <small>文件仅在本机解析</small>
        </span>
        <MoreHorizontal size={16} />
      </button>

      <div className="sidebar-spacer" />

      <div className="sandbox-status">
        <div className="sandbox-status__head">
          <span className="shield-badge"><ShieldCheck size={16} /></span>
          <div>
            <strong>离线沙盒</strong>
            <span>{online ? "网络可用 · 未发起请求" : "网络已断开 · 正常运行"}</span>
          </div>
          {!online && <WifiOff size={15} />}
        </div>
        <div className="sandbox-metrics">
          <div><span><Database size={13} /> 数据</span><strong>浏览器内存</strong></div>
          <div><span><HardDrive size={13} /> 快照</span><strong>{snapshot ? "localStorage" : "尚未保存"}</strong></div>
          <div><span><Layers3 size={13} /> 外部请求</span><strong>0</strong></div>
        </div>
        <div className="snapshot-detail">
          <span><LockKeyhole size={12} /> {snapshot ? `快照 ${formatTimestamp(snapshot.savedAt)}` : "数据不会离开此设备"}</span>
          {snapshot && (
            <button type="button" onClick={onClearSnapshot} title="清除本地快照">清除</button>
          )}
        </div>
      </div>

      <p className="sidebar-footnote">
        {dirty ? "当前规则有未保存修改" : snapshot ? "当前工作区已保存" : "保存后可跨刷新复现结果"}
      </p>
    </aside>
  );
}
