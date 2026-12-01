import type { RawRow } from './types';

export interface ParsedCsv {
  headers: string[];
  rows: RawRow[];
  /** 解析过程中发现的问题，供 UI 提示 */
  warnings: string[];
}

/** RFC 4180 风格解析：支持引号、转义引号、字段内换行；自动识别 \r\n / \n / \r */
export function parseCsv(text: string): string[][] {
  const grid: string[][] = [];
  let field = '';
  let row: string[] = [];
  let inQuotes = false;
  let fieldStarted = false;
  let sawContent = false;

  const pushField = () => {
    row.push(field);
    field = '';
    fieldStarted = false;
  };
  const pushRow = () => {
    pushField();
    grid.push(row);
    row = [];
    sawContent = false;
  };

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"' && !fieldStarted) {
      inQuotes = true;
      fieldStarted = true;
      sawContent = true;
      continue;
    }
    if (ch === ',') {
      pushField();
      sawContent = true;
      continue;
    }
    if (ch === '\n') {
      pushRow();
      continue;
    }
    if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      pushRow();
      continue;
    }
    field += ch;
    fieldStarted = true;
    sawContent = true;
  }
  if (field.length > 0 || row.length > 0 || sawContent) pushRow();
  return grid;
}

function uniqueHeader(name: string, used: Map<string, number>): string {
  const count = used.get(name) ?? 0;
  used.set(name, count + 1);
  return count === 0 ? name : `${name}_${count + 1}`;
}

export function parseCsvTable(text: string): ParsedCsv {
  const warnings: string[] = [];
  const grid = parseCsv(text).filter((cells) => cells.some((c) => c.trim() !== ''));
  if (grid.length === 0) {
    return { headers: [], rows: [], warnings: ['文件内容为空'] };
  }

  const headerUsed = new Map<string, number>();
  const headers = grid[0].map((h) => {
    const name = h.trim() || '（空列名）';
    return uniqueHeader(name, headerUsed);
  });

  const rows: RawRow[] = [];
  for (let r = 1; r < grid.length; r += 1) {
    const cells = grid[r];
    const values: Record<string, string> = {};
    headers.forEach((header, idx) => {
      values[header] = (cells[idx] ?? '').trim();
    });
    rows.push({ rowIndex: r, values });
    if (cells.length > headers.length) {
      warnings.push(`第 ${r} 行列数（${cells.length}）多于表头列数（${headers.length}），多余字段已忽略`);
    }
  }
  return { headers, rows, warnings };
}

function escapeCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function toCsv(headers: string[], rows: Record<string, string>[]): string {
  const lines = [headers.map(escapeCell).join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCell(row[h] ?? '')).join(','));
  }
  return `﻿${lines.join('\r\n')}`;
}

/** 触发浏览器下载（Blob + 本地内存，无任何网络请求） */
export function downloadText(filename: string, content: string, mime = 'text/csv;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
