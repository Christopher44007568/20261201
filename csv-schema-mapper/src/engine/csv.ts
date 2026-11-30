import type { Table } from './types';

/**
 * Minimal RFC 4180 style CSV parser. Runs entirely in the browser:
 * - supports quoted fields, escaped double quotes ("") and CRLF / LF
 * - strips a leading UTF-8 BOM
 * - preserves blank rows and empty cells
 */
export function parseCsv(text: string): Table {
  const input = text.startsWith('\uFEFF') ? text.slice(1) : text;
  const records: string[][] = [];
  let field = '';
  let row: string[] = [];
  let inQuotes = false;

  const pushField = () => {
    row.push(field);
    field = '';
  };
  const pushRow = () => {
    pushField();
    records.push(row);
    row = [];
  };

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (inQuotes) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      pushField();
    } else if (char === '\r') {
      if (input[i + 1] === '\n') {
        i += 1;
      }
      pushRow();
    } else if (char === '\n') {
      pushRow();
    } else {
      field += char;
    }
  }

  // Flush trailing field/row, but ignore a final empty line.
  if (field.length > 0 || row.length > 0) {
    pushRow();
  }

  if (records.length === 0) {
    return { columns: [], rows: [] };
  }

  const [header, ...dataRecords] = records;
  const width = header.length;
  const rows = dataRecords.map((record) => {
    const row: Record<string, string> = {};
    for (let col = 0; col < width; col += 1) {
      row[header[col]] = record[col] ?? '';
    }
    return row;
  });

  return { columns: [...header], rows };
}

function needsQuoting(value: string): boolean {
  return value.includes(',') || value.includes('"') || value.includes('\n') || value.includes('\r');
}

function escapeField(value: string): string {
  if (!needsQuoting(value)) {
    return value;
  }
  return `"${value.replace(/"/g, '""')}"`;
}

/** Serialize a table back to CSV with CRLF line endings (RFC 4180 default). */
export function toCsv(table: Table): string {
  if (table.columns.length === 0) {
    return '';
  }
  const lines = [
    table.columns.map(escapeField).join(','),
    ...table.rows.map((row) => table.columns.map((col) => escapeField(row[col] ?? '')).join(',')),
  ];
  return `${lines.join('\r\n')}\r\n`;
}
