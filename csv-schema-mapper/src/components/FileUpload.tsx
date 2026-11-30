import { useRef, useState } from 'react';
import type { Table } from '../engine/types';
import { parseCsv } from '../engine/csv';
import { readFileText } from '../lib/storage';

interface Props {
  table: Table | null;
  fileName: string | null;
  onLoaded: (fileName: string, table: Table) => void;
  onError: (message: string) => void;
  onReset: () => void;
}

export function FileUpload({ table, fileName, onLoaded, onError, onReset }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  async function handleFile(file: File | undefined) {
    if (!file) {
      return;
    }
    try {
      const text = await readFileText(file);
      const parsed = parseCsv(text);
      if (parsed.columns.length === 0) {
        onError('CSV 文件为空或缺少表头');
        return;
      }
      onLoaded(file.name, parsed);
    } catch (error) {
      onError(error instanceof Error ? error.message : '读取失败');
    }
  }

  return (
    <div className="panel">
      <h2>1. 载入本地 CSV</h2>
      <div
        className={`dropzone ${dragging ? 'dragging' : ''}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void handleFile(event.dataTransfer.files[0]);
        }}
      >
        <div>把 CSV 文件拖到这里，或</div>
        <div style={{ marginTop: 10 }}>
          <button className="primary" onClick={() => inputRef.current?.click()}>
            选择文件
          </button>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          hidden
          onChange={(event) => void handleFile(event.target.files?.[0])}
        />
      </div>
      {table && (
        <div className="file-meta">
          <span>
            当前文件：<strong>{fileName}</strong>
          </span>
          <span>
            {table.columns.length} 列 · {table.rows.length} 行
          </span>
          <button onClick={onReset}>更换文件</button>
        </div>
      )}
      <div className="privacy-note">
        数据仅在当前浏览器内解析与计算，不会上传到任何服务器、模型 API 或云存储。
      </div>
    </div>
  );
}
