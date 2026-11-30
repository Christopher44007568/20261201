import type { RefObject } from 'react';

interface Props {
  busy: boolean;
  fileInputRef: RefObject<HTMLInputElement>;
  onFiles: (files: FileList | null) => void;
  onLoadSamples: () => void;
  onReset: () => void;
  hasData: boolean;
}

export function Toolbar({
  busy,
  fileInputRef,
  onFiles,
  onLoadSamples,
  onReset,
  hasData,
}: Props) {
  return (
    <section className="toolbar">
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.ndjson,.jsonl"
        multiple
        hidden
        onChange={(e) => onFiles(e.target.files)}
      />
      <button
        className="btn btn-primary"
        disabled={busy}
        onClick={() => fileInputRef.current?.click()}
      >
        导入 CSV / NDJSON
      </button>
      <button className="btn" disabled={busy} onClick={onLoadSamples}>
        加载内置示例数据
      </button>
      {hasData && (
        <button className="btn btn-danger" disabled={busy} onClick={onReset}>
          清空全部数据
        </button>
      )}
      {busy && <span className="busy-hint">处理中…</span>}
    </section>
  );
}
