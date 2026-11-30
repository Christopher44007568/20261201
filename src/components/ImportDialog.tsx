import { useRef, useState } from 'react';
import {
  Braces,
  Check,
  FileSpreadsheet,
  Gauge,
  LoaderCircle,
  UploadCloud,
  X,
} from 'lucide-react';
import { formatBytes } from '../lib/format';
import type { WorkerProgress } from '../hooks/useRepairWorker';

interface ImportDialogProps {
  open: boolean;
  busy: boolean;
  progress: WorkerProgress | null;
  onClose: () => void;
  onImport: (csv: File, calibration: File | null) => void;
  onSample: () => void;
  onBenchmark: () => void;
}

function FileDrop({
  label,
  detail,
  accept,
  file,
  onFile,
  icon,
}: {
  label: string;
  detail: string;
  accept: string;
  file: File | null;
  onFile: (file: File | null) => void;
  icon: React.ReactNode;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  return (
    <div
      className={`file-drop ${dragging ? 'is-dragging' : ''} ${file ? 'has-file' : ''}`}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        const dropped = event.dataTransfer.files[0];
        if (dropped) onFile(dropped);
      }}
      onClick={() => inputRef.current?.click()}
      role="button"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') inputRef.current?.click();
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        hidden
        onChange={(event) => onFile(event.target.files?.[0] ?? null)}
      />
      <div className="file-drop-icon">{file ? <Check size={20} /> : icon}</div>
      <div className="file-drop-copy">
        <strong>{file ? file.name : label}</strong>
        <span>{file ? formatBytes(file.size) : detail}</span>
      </div>
      {file ? (
        <button
          type="button"
          className="icon-button compact"
          aria-label={`移除 ${file.name}`}
          onClick={(event) => {
            event.stopPropagation();
            onFile(null);
          }}
        >
          <X size={15} />
        </button>
      ) : (
        <UploadCloud size={18} className="file-drop-arrow" />
      )}
    </div>
  );
}

export function ImportDialog({
  open,
  busy,
  progress,
  onClose,
  onImport,
  onSample,
  onBenchmark,
}: ImportDialogProps) {
  const [csv, setCsv] = useState<File | null>(null);
  const [calibration, setCalibration] = useState<File | null>(null);

  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={busy ? undefined : onClose}>
      <section
        className="modal import-modal"
        onMouseDown={(event) => event.stopPropagation()}
        aria-modal="true"
        role="dialog"
        aria-labelledby="import-title"
      >
        <header className="modal-header">
          <div>
            <span className="eyebrow">LOCAL INGEST</span>
            <h2 id="import-title">导入观测与校准</h2>
            <p>文件只在当前浏览器内解析，不会上传或请求外部服务。</p>
          </div>
          <button className="icon-button" onClick={onClose} disabled={busy} aria-label="关闭">
            <X size={20} />
          </button>
        </header>

        <div className="import-stack">
          <FileDrop
            label="选择原始观测 CSV"
            detail="支持逗号、分号、制表符分隔，最多 200MB+"
            accept=".csv,.tsv,.txt,text/csv"
            file={csv}
            onFile={setCsv}
            icon={<FileSpreadsheet size={20} />}
          />
          <FileDrop
            label="选择校准参数 JSON"
            detail="推荐同时导入；兼容数组与站点/设备嵌套结构"
            accept=".json,application/json"
            file={calibration}
            onFile={setCalibration}
            icon={<Braces size={20} />}
          />
        </div>

        <div className="import-contract">
          <span>必需列</span>
          <code>station, device, timestamp, parameter, value</code>
          <span>可选列</span>
          <code>unit, timezone</code>
        </div>

        {busy && (
          <div className="import-progress">
            <div className="progress-label">
              <span>{progress?.message ?? '正在准备 Worker…'}</span>
              <strong>{Math.round(progress?.percent ?? 0)}%</strong>
            </div>
            <div className="progress-track">
              <span style={{ width: `${progress?.percent ?? 2}%` }} />
            </div>
            <small>
              {progress?.rows ? `${progress.rows.toLocaleString('zh-CN')} 行` : '解析在主线程外运行'}
              {progress?.bytes ? ` · ${formatBytes(progress.bytes)}` : ''}
            </small>
          </div>
        )}

        <div className="import-alternatives">
          <button className="text-action" onClick={onSample} disabled={busy}>
            载入 36 行演示数据
          </button>
          <button className="text-action benchmark-action" onClick={onBenchmark} disabled={busy}>
            <Gauge size={15} />
            运行 200MB 性能压测
          </button>
        </div>

        <footer className="modal-footer">
          <span className="privacy-note">Memory only · No network · No account</span>
          <div className="modal-actions">
            <button className="button ghost" onClick={onClose} disabled={busy}>
              取消
            </button>
            <button
              className="button primary"
              disabled={!csv || busy}
              onClick={() => csv && onImport(csv, calibration)}
            >
              {busy ? <LoaderCircle size={16} className="spin" /> : <UploadCloud size={16} />}
              {busy ? '正在导入' : '导入并归并'}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
