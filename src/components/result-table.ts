import type { MappingResult, MappingStatus } from '../core/types';
import { store } from '../state/store';

const STATUS_LABEL: Record<MappingStatus, string> = {
  current: '现行代码',
  mapped: '自动归一',
  ambiguous: '歧义待决',
  unresolved: '无法判定',
  manual: '人工决定',
};

const FILTERS: { key: MappingStatus | 'all'; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'ambiguous', label: '歧义待决' },
  { key: 'unresolved', label: '无法判定' },
  { key: 'mapped', label: '自动归一' },
  { key: 'current', label: '现行代码' },
  { key: 'manual', label: '人工决定' },
];

export class ResultTable extends HTMLElement {
  private filter: MappingStatus | 'all' = 'all';

  connectedCallback(): void {
    this.render();
    store.subscribe(() => this.render());
  }

  private render(): void {
    const dataset = store.getState();
    const results = dataset.results.filter(
      (result) => this.filter === 'all' || result.status === this.filter,
    );

    this.innerHTML = `
      <section class="card" style="margin-top:16px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <h2 style="margin:0">归一结果（点击行查看映射依据/人工决定）</h2>
          <div class="filters">
            ${FILTERS.map((filter) => `
              <button data-filter="${filter.key}"
                class="${this.filter === filter.key ? 'primary' : ''}">
                ${filter.label}
              </button>
            `).join('')}
          </div>
        </div>
        ${results.length === 0 ? '<p class="muted" style="margin-top:16px">暂无数据，请先导入业务记录表。</p>' : ''}
        ${results.length ? `
        <div style="overflow:auto;max-height:560px;margin-top:12px">
          <table>
            <thead>
              <tr>
                <th>行号</th><th>原代码</th><th>业务名称</th>
                <th>最终代码</th><th>最终名称</th><th>状态</th>
                <th>依据摘要</th><th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${results.map((result) => this.rowHtml(result)).join('')}
            </tbody>
          </table>
        </div>` : ''}
      </section>
    `;

    this.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((button) => {
      button.addEventListener('click', () => {
        this.filter = button.dataset.filter as MappingStatus | 'all';
        this.render();
      });
    });
    this.querySelectorAll<HTMLTableRowElement>('tr[data-row]').forEach((row) => {
      row.addEventListener('click', (event) => {
        if ((event.target as HTMLElement).closest('button')) return;
        const rowIndex = Number(row.dataset.row);
        this.dispatchEvent(new CustomEvent('open-detail', {
          detail: { rowIndex }, bubbles: true, composed: true,
        }));
      });
    });
    this.querySelectorAll<HTMLButtonElement>('[data-decide]').forEach((button) => {
      button.addEventListener('click', () => {
        this.dispatchEvent(new CustomEvent('open-detail', {
          detail: { rowIndex: Number(button.dataset.decide) },
          bubbles: true, composed: true,
        }));
      });
    });
  }

  private rowHtml(result: MappingResult): string {
    const summary = result.evidence.map((item) => item.detail).join('；');
    const needsAction = result.status === 'ambiguous' || result.status === 'unresolved';
    return `
      <tr data-row="${result.rowIndex}" style="cursor:pointer;${
        result.status === 'ambiguous' ? 'background:var(--warning-soft)' : ''
      }${result.status === 'unresolved' ? 'background:var(--danger-soft)' : ''}">
        <td class="mono">${result.rowIndex}</td>
        <td class="mono">${result.originalCode || '—'}</td>
        <td>${result.name || '—'}</td>
        <td class="mono">${result.finalCode || '—'}</td>
        <td>${result.finalName || '—'}</td>
        <td><span class="badge ${result.status}">${STATUS_LABEL[result.status]}</span></td>
        <td style="max-width:380px">
          <div style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">
            ${summary}
          </div>
        </td>
        <td>
          <button data-decide="${result.rowIndex}">
            ${needsAction ? '人工决定' : '查看依据'}
          </button>
        </td>
      </tr>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'result-table': ResultTable;
  }
}
