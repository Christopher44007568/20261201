import { useRef } from 'react';
import type { CsvTable } from '../lib/types';
import { parseCsv } from '../lib/csv';

interface Props {
  label: string;
  table: CsvTable | null;
  onLoad: (table: CsvTable) => void;
}

export default function FileLoader({ label, table, onLoad }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    const text = await file.text();
    const parsed = parseCsv(text);
    if (parsed.length === 0) {
      alert('文件为空或无法解析');
      return;
    }
    const headers = parsed[0]!;
    onLoad({ fileName: file.name, headers, rows: parsed.slice(1) });
  };

  return (
    <div className="file-loader">
      <div className="file-loader-head">
        <strong>{label}</strong>
        <button onClick={() => inputRef.current?.click()}>选择 CSV</button>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
            e.target.value = '';
          }}
        />
      </div>
      {table ? (
        <div className="file-meta">
          <div>
            文件：<code>{table.fileName}</code>
          </div>
          <div>
            {table.rows.length} 行 × {table.headers.length} 列
          </div>
          <div className="col-tags">
            {table.headers.map((h) => (
              <span key={h} className="tag">
                {h}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div className="file-meta empty">尚未加载</div>
      )}
    </div>
  );
}
