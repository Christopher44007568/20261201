import { downloadText, exportMappedCsv, exportMappedJson } from '../core/exporter';
import { store } from '../state/store';

export class ExportPanel extends HTMLElement {
  connectedCallback(): void {
    this.render();
    store.subscribe(() => this.render());
  }

  private render(): void {
    const dataset = store.getState();
    const disabled = dataset.results.length === 0;
    const pending = dataset.results.filter(
      (result) => result.status === 'ambiguous' || result.status === 'unresolved',
    ).length;

    this.innerHTML = `
      <section class="card" style="margin-top:16px">
        <h2 style="margin:0 0 4px">导出归一结果</h2>
        <p class="muted" style="margin:0 0 12px;font-size:12px">
          CSV 保留全部原始业务列并追加归一列，每条记录都含原代码与最终映射；
          JSON 额外包含完整证据链与候选。文件在浏览器本地生成并直接下载。
          ${pending ? `当前仍有 <strong>${pending}</strong> 条歧义/未决记录，导出时最终代码将留空。` : ''}
        </p>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="primary" id="export-csv" ${disabled ? 'disabled' : ''}>导出 CSV</button>
          <button id="export-json" ${disabled ? 'disabled' : ''}>导出 JSON（含证据链）</button>
        </div>
      </section>
    `;

    this.querySelector('#export-csv')?.addEventListener('click', () => {
      const state = store.getState();
      const csv = exportMappedCsv(state.business, state.results, state.businessHeaders);
      downloadText('归一结果.csv', `\uFEFF${csv}`, 'text/csv');
    });
    this.querySelector('#export-json')?.addEventListener('click', () => {
      const state = store.getState();
      downloadText('归一结果.json', exportMappedJson(state.business, state.results), 'application/json');
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'export-panel': ExportPanel;
  }
}
