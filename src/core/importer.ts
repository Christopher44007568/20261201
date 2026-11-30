import { parseCsv, type CsvTable } from './csv';
import type {
  BusinessRecord,
  ChangeEvent,
  ChangeEventType,
  DivisionRecord,
} from './types';
import { normalizeCode } from './name-normalize';

export interface ImportIssue {
  row: number;
  message: string;
}

export interface DivisionImport {
  records: DivisionRecord[];
  issues: ImportIssue[];
}

const CODE_HEADERS = ['code', '代码', '区划代码', '行政区划代码', '原代码'];
const NAME_HEADERS = ['name', '名称', '区划名称', '行政区划名称'];
const PARENT_HEADERS = ['parent', 'parentcode', '上级代码', '父代码', '上级'];
const YEAR_HEADERS = ['year', '年份', '年度', '版本'];

function pick(row: Record<string, string>, headers: string[]): string {
  for (const header of headers) {
    for (const key of Object.keys(row)) {
      if (key.replace(/\s+/g, '').toLowerCase() === header) return row[key];
    }
  }
  return '';
}

export function parseDivisionTable(
  text: string,
  fallbackYear: number,
): DivisionImport {
  const table: CsvTable = parseCsv(text);
  const records: DivisionRecord[] = [];
  const issues: ImportIssue[] = [];
  table.rows.forEach((row, offset) => {
    const rowNumber = offset + 2;
    const code = normalizeCode(pick(row, CODE_HEADERS));
    const name = pick(row, NAME_HEADERS);
    if (!code || !name) {
      issues.push({ row: rowNumber, message: '缺少代码或名称，已跳过' });
      return;
    }
    const yearValue = pick(row, YEAR_HEADERS);
    const year = Number.parseInt(yearValue, 10);
    records.push({
      code,
      name,
      parentCode: normalizeCode(pick(row, PARENT_HEADERS)),
      year: Number.isFinite(year) ? year : fallbackYear,
    });
  });
  return { records, issues };
}

const EVENT_TYPE_HEADERS = ['type', '事件类型', '类型', '变更类型'];
const OLD_CODE_HEADERS = ['oldcode', '原代码', '旧代码', '变更前代码'];
const NEW_CODE_HEADERS = ['newcode', '新代码', '变更后代码', '后继代码'];
const OLD_NAME_HEADERS = ['oldname', '原名称', '旧名称', '变更前名称'];
const NEW_NAME_HEADERS = ['newname', '新名称', '变更后名称', '后继名称'];
const REASON_HEADERS = ['reason', '依据', '说明', '备注', '事件依据'];

const EVENT_TYPES: ChangeEventType[] = [
  'rename', 'recode', 'restructure', 'split', 'merge',
  'move', 'abolish', 'establish',
];

export function parseEventTable(text: string): { events: ChangeEvent[]; issues: ImportIssue[] } {
  const table = parseCsv(text);
  const events: ChangeEvent[] = [];
  const issues: ImportIssue[] = [];
  table.rows.forEach((row, offset) => {
    const rowNumber = offset + 2;
    const oldCode = normalizeCode(pick(row, OLD_CODE_HEADERS));
    const newCode = normalizeCode(pick(row, NEW_CODE_HEADERS));
    const year = Number.parseInt(pick(row, YEAR_HEADERS), 10);
    if (!oldCode && !newCode) {
      issues.push({ row: rowNumber, message: '事件缺少原代码/新代码，已跳过' });
      return;
    }
    if (!Number.isFinite(year)) {
      issues.push({ row: rowNumber, message: '事件年份缺失或非法，已跳过' });
      return;
    }
    const rawType = pick(row, EVENT_TYPE_HEADERS).toLowerCase();
    const type = (EVENT_TYPES as string[]).includes(rawType)
      ? (rawType as ChangeEventType)
      : inferType(pick(row, OLD_NAME_HEADERS), pick(row, NEW_NAME_HEADERS));
    events.push({
      year,
      oldCode,
      newCode,
      type,
      oldName: pick(row, OLD_NAME_HEADERS),
      newName: pick(row, NEW_NAME_HEADERS),
      reason: pick(row, REASON_HEADERS) || '来自显式事件表',
      source: 'manual',
    });
  });
  return { events, issues };
}

function inferType(oldName: string, newName: string): ChangeEventType {
  if (oldName && newName && /区$/.test(newName) && !/区$/.test(oldName)) {
    return 'restructure';
  }
  return 'recode';
}

const BIZ_CODE_HEADERS = ['originalcode', '业务代码', '原代码', '代码', '区划代码'];
const BIZ_NAME_HEADERS = ['businessname', 'name', '名称', '区划名称'];
const BIZ_PARENT_HEADERS = ['bizparent', '上级代码', '父代码', '上级'];
const BIZ_YEAR_HEADERS = ['bizyear', '业务年份', '年份', '年度'];

export function parseBusinessTable(text: string): {
  records: BusinessRecord[];
  headers: string[];
  issues: ImportIssue[];
} {
  const table = parseCsv(text);
  const records: BusinessRecord[] = [];
  const issues: ImportIssue[] = [];
  table.rows.forEach((row, offset) => {
    const rowNumber = offset + 2;
    const originalCode = pick(row, BIZ_CODE_HEADERS);
    const name = pick(row, BIZ_NAME_HEADERS);
    if (!originalCode && !name) {
      issues.push({ row: rowNumber, message: '业务记录代码与名称均为空，已跳过' });
      return;
    }
    const yearValue = pick(row, BIZ_YEAR_HEADERS);
    const bizYear = Number.parseInt(yearValue, 10);
    records.push({
      rowIndex: rowNumber,
      originalCode,
      name,
      parentCode: normalizeCode(pick(row, BIZ_PARENT_HEADERS)),
      bizYear: Number.isFinite(bizYear) ? bizYear : null,
      raw: row,
    });
  });
  return { records, headers: table.headers, issues };
}
