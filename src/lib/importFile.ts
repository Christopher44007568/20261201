import { csvRowsToObjects, parseCsv, parseNdjson } from './parsers';
import { normalizeRows } from './normalize';
import type { ImportSource, LogRecord } from '../types';

let sourceSeq = 0;

export interface ImportResult {
  source: ImportSource;
  records: LogRecord[];
}

export async function importFile(file: File): Promise<ImportResult> {
  const text = await file.text();
  const name = file.name.toLowerCase();
  if (name.endsWith('.csv')) {
    return buildImport(file.name, 'csv', csvRowsToObjects(parseCsv(text)));
  }
  if (name.endsWith('.ndjson') || name.endsWith('.jsonl')) {
    return buildImport(file.name, 'ndjson', parseNdjson(text));
  }
  throw new Error(`不支持的文件类型：${file.name}（仅支持 .csv / .ndjson / .jsonl）`);
}

export async function importFromUrl(url: string, name: string): Promise<ImportResult> {
  // 同源静态资源，fetch 仅访问本地站点，不触达任何后端/云服务
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`加载示例失败：${resp.status}`);
  const text = await resp.text();
  const format: 'csv' | 'ndjson' = url.endsWith('.csv') ? 'csv' : 'ndjson';
  const rows =
    format === 'csv' ? csvRowsToObjects(parseCsv(text)) : parseNdjson(text);
  return buildImport(name, format, rows);
}

function buildImport(
  name: string,
  format: 'csv' | 'ndjson',
  rows: Record<string, string>[],
): ImportResult {
  sourceSeq += 1;
  const source: ImportSource = {
    id: `src-${Date.now()}-${sourceSeq}`,
    name,
    format,
    recordCount: rows.length,
    importedAt: Date.now(),
  };
  return { source, records: normalizeRows(rows, source) };
}
