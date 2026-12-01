import type { ColumnDef, PaginationResult, RowData, TableDataset } from '../types';

function downloadBlob(content: BlobPart, filename: string, mime: string): void {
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

function escapeCsv(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportManifestCsv(result: PaginationResult, dataset: TableDataset): void {
  const rows = ['页码,块类型,分组,起始行ID,结束行ID,行数,内容高度px,是否超高,是否固定'];
  const rowById = new Map(dataset.rows.map((row) => [row.id, row]));
  for (const page of result.pages) {
    for (const block of page.blocks) {
      const start = block.rowIds[0];
      const end = block.rowIds[block.rowIds.length - 1];
      const group = block.groupKey
        ? rowById.get(start)?.groupKey ?? block.groupKey
        : '';
      rows.push(
        [
          page.index + 1,
          block.kind,
          group,
          start,
          end,
          block.rowIds.length,
          Math.round(block.heightPx),
          block.overflow ? '是' : '否',
          block.pinned ? '是' : '否',
        ]
          .map((value) => escapeCsv(String(value)))
          .join(','),
      );
    }
  }
  downloadBlob(`\uFEFF${rows.join('\n')}`, '分页清单.csv', 'text/csv;charset=utf-8');
}

export function exportManifestJson(result: PaginationResult): void {
  const payload = {
    generatedAt: new Date().toISOString(),
    pageCount: result.pages.length,
    usableHeightPx: result.usableHeightPx,
    headerHeightPx: result.headerHeightPx,
    pages: result.pages.map((page) => ({
      page: page.index + 1,
      rowCount: page.rowCount,
      rowIds: page.rowIds,
      groups: page.groups,
      ranges: page.ranges,
      contentHeightPx: Math.round(page.contentHeightPx),
      hasOverflowBlock: page.hasOverflowBlock,
      blocks: page.blocks.map((block) => ({
        id: block.id,
        kind: block.kind,
        groupKey: block.groupKey,
        rowIds: block.rowIds,
        heightPx: Math.round(block.heightPx),
        pinned: block.pinned,
        overflow: block.overflow,
      })),
    })),
  };
  downloadBlob(JSON.stringify(payload, null, 2), '分页清单.json', 'application/json');
}

function parseCsv(text: string): string[][] {
  const records: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') {
        index += 1;
      }
      row.push(field);
      if (row.some((cell) => cell.length > 0)) {
        records.push(row);
      }
      row = [];
      field = '';
    } else {
      field += char;
    }
  }
  row.push(field);
  if (row.some((cell) => cell.length > 0)) {
    records.push(row);
  }
  return records;
}

/**
 * 读取本地 CSV：首行为表头，若包含“分组”列则作为分组字段，
 * 否则按每 10 行自动生成一个分组，保证分组规则始终可用。
 */
export function datasetFromCsv(text: string): TableDataset {
  const records = parseCsv(text.trim());
  if (records.length < 2) {
    throw new Error('CSV 至少需要表头和一行数据');
  }
  const headers = records[0].map((header) => header.trim());
  const groupColumnIndex = headers.findIndex((header) => header === '分组' || header === 'group');
  const columns: ColumnDef[] = headers
    .filter((_, index) => index !== groupColumnIndex)
    .map((header, index) => ({
      key: `col_${index}`,
      title: header || `列 ${index + 1}`,
      width: Math.max(90, Math.min(260, String(header).length * 18 + 70)),
    }));

  const rows: RowData[] = [];
  records.slice(1).forEach((record, recordIndex) => {
    const cells: Record<string, string> = {};
    let columnCursor = 0;
    record.forEach((value, cellIndex) => {
      if (cellIndex === groupColumnIndex) {
        return;
      }
      const column = columns[columnCursor];
      if (column) {
        cells[column.key] = value;
      }
      columnCursor += 1;
    });
    const explicitGroup = groupColumnIndex >= 0 ? record[groupColumnIndex] : '';
    rows.push({
      id: `R${String(recordIndex + 1).padStart(3, '0')}`,
      groupKey: explicitGroup || `自动分组 ${Math.floor(recordIndex / 10) + 1}`,
      cells,
    });
  });

  return {
    columns,
    rows,
    groupLabels: {},
  } satisfies TableDataset;
}

export function readTextFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('文件读取失败'));
    reader.readAsText(file, 'utf-8');
  });
}

export function downloadSampleCsv(dataset: TableDataset): void {
  const header = ['分组', ...dataset.columns.map((column) => column.title)];
  const lines = [header.map(escapeCsv).join(',')];
  for (const row of dataset.rows) {
    lines.push(
      [row.groupKey, ...dataset.columns.map((column) => row.cells[column.key] ?? '')]
        .map(escapeCsv)
        .join(','),
    );
  }
  downloadBlob(`\uFEFF${lines.join('\n')}`, '示例表格数据.csv', 'text/csv;charset=utf-8');
}
