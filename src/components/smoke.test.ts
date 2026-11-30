// @vitest-environment jsdom
import { describe, expect, it, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseBusinessTable, parseDivisionTable, parseEventTable } from '../core/importer';
import { store } from '../state/store';
import { FileImportPanel } from './file-import';
import { StatsDashboard } from './stats-dashboard';
import { ResultTable } from './result-table';
import { DetailDrawer } from './detail-drawer';

customElements.define('file-import-panel', FileImportPanel);
customElements.define('stats-dashboard', StatsDashboard);
customElements.define('result-table', ResultTable);
customElements.define('detail-drawer', DetailDrawer);

const sampleDir = join(process.cwd(), 'public', 'sample');

function loadSampleIntoStore(): void {
  store.setHistory(
    parseDivisionTable(readFileSync(join(sampleDir, 'history.csv'), 'utf8'), 0).records,
    'history.csv',
  );
  store.setCurrent(
    parseDivisionTable(readFileSync(join(sampleDir, 'current.csv'), 'utf8'), 2024).records,
    'current.csv',
  );
  store.setEvents(
    parseEventTable(readFileSync(join(sampleDir, 'events.csv'), 'utf8')).events,
    'events.csv',
  );
  const business = parseBusinessTable(
    readFileSync(join(sampleDir, 'business.csv'), 'utf8'),
  );
  store.setBusiness(business.records, business.headers, 'business.csv');
}

describe('Web Components 冒烟', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    store.resetAll();
  });

  it('导入面板、仪表板、结果表均可渲染并展示数据', () => {
    loadSampleIntoStore();
    const importPanel = new FileImportPanel();
    const dashboard = new StatsDashboard();
    const table = new ResultTable();
    document.body.append(importPanel, dashboard, table);

    expect(importPanel.textContent).toContain('数据导入');
    expect(table.querySelectorAll('tbody tr').length).toBe(store.getState().results.length);
    const ambiguousRows = table.querySelectorAll('tr .badge.ambiguous');
    expect(ambiguousRows.length).toBeGreaterThan(0);
    expect(dashboard.textContent).toContain('归一总览');
  });

  it('详情抽屉打开后保存人工决定，结果状态变为人工决定', () => {
    loadSampleIntoStore();
    const table = new ResultTable();
    const drawer = new DetailDrawer();
    document.body.append(table, drawer);

    const target = store.getState().results.find((result) => result.status === 'ambiguous')!;
    drawer.open(target.rowIndex);
    expect(drawer.textContent).toContain('映射依据链');

    const codeInput = drawer.querySelector('#final-code') as HTMLInputElement;
    const nameInput = drawer.querySelector('#final-name') as HTMLInputElement;
    codeInput.value = '331003';
    nameInput.value = '黄岩区';
    (drawer.querySelector('#save') as HTMLButtonElement).click();

    const after = store
      .getState()
      .results.find((result) => result.rowIndex === target.rowIndex)!;
    expect(after.status).toBe('manual');
    expect(after.finalCode).toBe('331003');
    expect(drawer.innerHTML).toBe('');
  });

  it('筛选按钮只显示歧义记录', () => {
    loadSampleIntoStore();
    const table = new ResultTable();
    document.body.append(table);
    const ambiguousCount = store
      .getState()
      .results.filter((result) => result.status === 'ambiguous').length;
    const filterButton = table.querySelector('[data-filter="ambiguous"]') as HTMLButtonElement;
    filterButton.click();
    expect(table.querySelectorAll('tbody tr').length).toBe(ambiguousCount);
  });
});
