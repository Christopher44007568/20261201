import type { PageSettings, RowData, TableDataset } from '../types';

export interface Measurement {
  rowHeights: Map<string, number>;
  headerHeightPx: number;
}

const HIDDEN_CONTAINER_ID = '__table_pagination_measure_container__';

function getContainer(): HTMLElement {
  let container = document.getElementById(HIDDEN_CONTAINER_ID);
  if (!container) {
    container = document.createElement('div');
    container.id = HIDDEN_CONTAINER_ID;
    container.setAttribute('aria-hidden', 'true');
    container.style.position = 'absolute';
    container.style.left = '-10000px';
    container.style.top = '0';
    container.style.visibility = 'hidden';
    container.style.pointerEvents = 'none';
    document.body.appendChild(container);
  }
  return container;
}

/**
 * 在离屏容器中以与预览完全一致的排版参数渲染表格，
 * 读取真实 DOM 高度；字体、内边距或可用宽度变化都会触发重新测量。
 */
export function measureRows(
  dataset: TableDataset,
  settings: PageSettings,
  usableWidthPx: number,
): Measurement {
  const container = getContainer();
  container.innerHTML = '';

  const table = document.createElement('table');
  table.style.tableLayout = 'fixed';
  table.style.width = `${usableWidthPx}px`;
  table.style.borderCollapse = 'collapse';
  table.style.fontSize = `${settings.fontSizePx}px`;
  table.style.lineHeight = String(settings.lineHeight);

  const colgroup = document.createElement('colgroup');
  const pinCol = document.createElement('col');
  pinCol.style.width = '34px';
  colgroup.appendChild(pinCol);
  for (const column of dataset.columns) {
    const col = document.createElement('col');
    if (column.width) {
      col.style.width = `${column.width}px`;
    }
    colgroup.appendChild(col);
  }
  table.appendChild(colgroup);

  const thead = document.createElement('thead');
  const headerRow = document.createElement('tr');
  const pinHeader = document.createElement('th');
  pinHeader.style.padding = `${settings.cellPaddingPx}px`;
  pinHeader.style.textAlign = 'center';
  headerRow.appendChild(pinHeader);
  for (const column of dataset.columns) {
    const cell = document.createElement('th');
    cell.textContent = column.title;
    cell.style.padding = `${settings.cellPaddingPx}px`;
    cell.style.textAlign = 'left';
    headerRow.appendChild(cell);
  }
  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  for (const row of dataset.rows) {
    const tr = document.createElement('tr');
    tr.dataset.rowId = row.id;
    const pinCell = document.createElement('td');
    pinCell.style.padding = `${settings.cellPaddingPx}px`;
    tr.appendChild(pinCell);
    for (const column of dataset.columns) {
      const cell = document.createElement('td');
      cell.textContent = row.cells[column.key] ?? '';
      cell.style.padding = `${settings.cellPaddingPx}px`;
      cell.style.verticalAlign = 'top';
      tr.appendChild(cell);
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  container.appendChild(table);

  const rowHeights = new Map<string, number>();
  for (const tr of tbody.querySelectorAll('tr')) {
    const rowId = tr.dataset.rowId;
    if (rowId) {
      rowHeights.set(rowId, tr.getBoundingClientRect().height);
    }
  }
  const headerHeightPx = headerRow.getBoundingClientRect().height;
  container.innerHTML = '';

  if (dataset.rows.length === 0) {
    return { rowHeights, headerHeightPx };
  }

  const missing: RowData[] = [];
  for (const row of dataset.rows) {
    if (!rowHeights.has(row.id)) {
      missing.push(row);
    }
  }
  if (missing.length > 0) {
    throw new Error(`行高测量失败：${missing.length} 行未获得高度`);
  }
  return { rowHeights, headerHeightPx };
}
