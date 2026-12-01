import type { Dataset } from "../types";

function parseRecords(text: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let current = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      record.push(current);
      current = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      record.push(current);
      current = "";
      if (record.some((cell) => cell.trim().length > 0)) records.push(record);
      record = [];
      if (char === "\r" && text[index + 1] === "\n") index += 1;
    } else {
      current += char;
    }
  }

  record.push(current);
  if (record.some((cell) => cell.trim().length > 0)) records.push(record);
  return records.map((cells) => cells.map((cell) => cell.trim()));
}

export function parseCsv(text: string, name: string): Dataset {
  const normalized = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const records = parseRecords(normalized);
  if (records.length < 2) {
    throw new Error("CSV 至少需要一行表头和一行数据");
  }

  const rawColumns = records[0].map((header, index) =>
    header.replace(/^"|"$/g, "").trim() || `column_${index + 1}`,
  );
  const usedNames = new Map<string, number>();
  const columns = rawColumns.map((column) => {
    const count = usedNames.get(column) ?? 0;
    usedNames.set(column, count + 1);
    return count === 0 ? column : `${column}_${count + 1}`;
  });
  if (columns.length > 40) {
    throw new Error("为保持界面清晰，单次最多导入 40 列");
  }

  const rows = records.slice(1).map((cells) => {
    return Object.fromEntries(columns.map((column, index) => [column, cells[index] ?? ""]));
  });
  if (rows.length > 500) {
    throw new Error("本地沙盒单次最多导入 500 行");
  }

  return {
    id: `custom-${Date.now()}`,
    name,
    description: "从本地 CSV 导入 · 数据不会离开浏览器",
    columns,
    rows,
    builtin: false,
  };
}

export function toCsv(dataset: Dataset): string {
  const escape = (value: string) => {
    if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
    return value;
  };
  return [
    dataset.columns.map(escape).join(","),
    ...dataset.rows.map((row) => dataset.columns.map((column) => escape(row[column] ?? "")).join(",")),
  ].join("\n");
}
