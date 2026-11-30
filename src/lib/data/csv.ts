import type { DataRecord, RecordStatus } from '../engine/types';

const VALID_STATUSES: RecordStatus[] = ['active', 'draft', 'archived', 'excluded'];

function parseCell(raw: string): string {
  return raw.trim().replace(/^"|"$/g, '').replace(/""/g, '"');
}

function parseValue(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'na') {
    return null;
  }
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

/**
 * 解析本地 CSV 文件（FileReader 读取，不上传任何数据）。
 * 表头需包含 id,group,seq,value,status（大小写不敏感，顺序任意）。
 * value 留空表示空值；0 解析为真实零。
 */
export function parseCsv(text: string): DataRecord[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length < 2) {
    throw new Error('CSV 至少需要表头和一行数据');
  }
  const header = lines[0].split(',').map((cell) => parseCell(cell).toLowerCase());
  const indexOf = (name: string) => header.indexOf(name);
  const required = ['id', 'group', 'seq', 'value', 'status'];
  const missing = required.filter((name) => indexOf(name) === -1);
  if (missing.length > 0) {
    throw new Error(`CSV 缺少必需列：${missing.join('、')}`);
  }

  return lines.slice(1).map((line, rowIndex) => {
    const cells = line.split(',').map(parseCell);
    const status = cells[indexOf('status')] as RecordStatus;
    return {
      id: cells[indexOf('id')] || `row-${rowIndex + 1}`,
      group: cells[indexOf('group')] || '默认组',
      seq: Number(cells[indexOf('seq')]) || rowIndex + 1,
      value: parseValue(cells[indexOf('value')]),
      status: VALID_STATUSES.includes(status) ? status : 'active'
    };
  });
}

export function toCsv(records: DataRecord[]): string {
  const rows = ['id,group,seq,value,status'];
  for (const record of records) {
    rows.push(
      [
        record.id,
        record.group,
        String(record.seq),
        record.value === null ? '' : String(record.value),
        record.status
      ].join(',')
    );
  }
  return rows.join('\n');
}
