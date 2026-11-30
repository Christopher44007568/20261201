/** 最小 RFC 4180 CSV 解析：支持引号包裹、转义引号与字段内换行。 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const pushField = () => {
    row.push(field);
    field = '';
  };
  const pushRow = () => {
    pushField();
    rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      pushField();
    } else if (ch === '\n') {
      pushRow();
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      pushRow();
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) pushRow();
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

/** 表头行 + 数据行 -> 原始字段对象数组（键全部 trim）。 */
export function csvRowsToObjects(rows: string[][]): Record<string, string>[] {
  if (rows.length === 0) return [];
  const header = (rows[0] ?? []).map((h) => h.trim());
  return rows.slice(1).map((cells) => {
    const obj: Record<string, string> = {};
    header.forEach((key, idx) => {
      obj[key] = (cells[idx] ?? '').trim();
    });
    return obj;
  });
}

export function parseNdjson(text: string): Record<string, string>[] {
  const out: Record<string, string>[] = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch (err) {
      throw new Error(`NDJSON 第 ${idx + 1} 行不是合法 JSON：${(err as Error).message}`);
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error(`NDJSON 第 ${idx + 1} 行不是 JSON 对象`);
    }
    const obj: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      obj[k] = v === null || v === undefined ? '' : String(v);
    }
    out.push(obj);
  });
  return out;
}

/** 按候选别名取字段（大小写与下划线/空格不敏感）。 */
export function pickField(
  obj: Record<string, string>,
  aliases: string[],
): string {
  const normalized = new Map<string, string>();
  for (const [k, v] of Object.entries(obj)) {
    normalized.set(k.trim().toLowerCase().replace(/[\s_-]+/g, ''), v);
  }
  for (const alias of aliases) {
    const key = alias.toLowerCase().replace(/[\s_-]+/g, '');
    const value = normalized.get(key);
    if (value !== undefined && value !== '') return value;
  }
  return '';
}
