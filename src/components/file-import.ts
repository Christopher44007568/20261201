import { parseBusinessTable, parseDivisionTable, parseEventTable } from '../core/importer';
import { store } from '../state/store';

const SLOTS = [
  { key: 'history', label: '历史代码表', hint: '列：代码,名称,上级代码,年份（可多年快照）' },
  { key: 'current', label: '现行代码表', hint: '列：代码,名称,上级代码,年份' },
  { key: 'events', label: '变更事件表（可选）', hint: '列：年份,原代码,新代码,事件类型,原名称,新名称,依据' },
  { key: 'business', label: '业务记录', hint: '至少含代码列；其余业务列导出时原样保留' },
] as const;

type SlotKey = (typeof SLOTS)[number]['key'];

export class FileImportPanel extends HTMLElement {
  connectedCallback(): void {
    this.render(store.getState().loadedFiles);
    store.subscribe((dataset) => this.render(dataset.loadedFiles));
  }

  private render(loadedFiles: Record<string, string>): void {
    this.innerHTML = `
      <section class="card">
        <h2 style="margin:0 0 4px">数据导入</h2>
        <p class="muted" style="margin:0 0 12px">
          全部文件仅在本机浏览器内解析，不会发起任何网络请求。
        </p>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px">
          ${SLOTS.map((slot) => `
            <label class="import-slot" data-slot="${slot.key}">
              <strong>${slot.label}</strong>
              <span class="muted" style="font-size:12px">${slot.hint}</span>
              <input type="file" accept=".csv,text/csv" data-slot="${slot.key}" hidden />
              <span class="filename mono">${loadedFiles[slot.key] ?? '点击选择 CSV 文件'}</span>
            </label>
          `).join('')}
        </div>
        <div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap">
          <button class="primary" id="load-sample">加载内置示例数据</button>
          <button id="reset-all">清空全部数据与人工决定</button>
        </div>
        <div id="import-issues" class="muted" style="margin-top:8px;font-size:12px"></div>
      </section>
    `;

    this.querySelectorAll('input[type=file]').forEach((input) => {
      input.addEventListener('change', () => this.handleFile(input as HTMLInputElement));
    });
    this.querySelector('#load-sample')!.addEventListener('click', () => this.loadSample());
    this.querySelector('#reset-all')!.addEventListener('click', () => {
      if (confirm('确定清空已导入数据和全部人工决定吗？')) store.resetAll();
    });
  }

  private async handleFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    const slot = input.dataset.slot as SlotKey;
    if (!file) return;
    const text = await file.text();
    const issues: string[] = [];
    if (slot === 'history') {
      const result = parseDivisionTable(text, 0);
      store.setHistory(result.records, file.name);
      issues.push(...result.issues.map((issue) => `历史表第 ${issue.row} 行：${issue.message}`));
    } else if (slot === 'current') {
      const result = parseDivisionTable(text, new Date().getFullYear());
      store.setCurrent(result.records, file.name);
      issues.push(...result.issues.map((issue) => `现行表第 ${issue.row} 行：${issue.message}`));
    } else if (slot === 'events') {
      const result = parseEventTable(text);
      store.setEvents(result.events, file.name);
      issues.push(...result.issues.map((issue) => `事件表第 ${issue.row} 行：${issue.message}`));
    } else {
      const result = parseBusinessTable(text);
      store.setBusiness(result.records, result.headers, file.name);
      issues.push(...result.issues.map((issue) => `业务表第 ${issue.row} 行：${issue.message}`));
    }
    const issueBox = this.querySelector('#import-issues');
    if (issueBox) issueBox.textContent = issues.join('；');
  }

  private async loadSample(): Promise<void> {
    const [history, current, events, business] = await Promise.all(
      ['history', 'current', 'events', 'business'].map((name) =>
        fetch(`./sample/${name}.csv`).then((response) => response.text()),
      ),
    );
    store.setHistory(parseDivisionTable(history, 0).records, '示例：history.csv');
    store.setCurrent(parseDivisionTable(current, 2024).records, '示例：current.csv');
    store.setEvents(parseEventTable(events).events, '示例：events.csv');
    const parsed = parseBusinessTable(business);
    store.setBusiness(parsed.records, parsed.headers, '示例：business.csv');
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'file-import-panel': FileImportPanel;
  }
}
