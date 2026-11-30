import type { MappingStatus } from '../core/types';
import { store } from '../state/store';

const STATUS_ITEMS: { key: MappingStatus; label: string }[] = [
  { key: 'current', label: '现行代码' },
  { key: 'mapped', label: '自动归一' },
  { key: 'ambiguous', label: '歧义待决' },
  { key: 'unresolved', label: '无法判定' },
  { key: 'manual', label: '人工决定' },
];

export class StatsDashboard extends HTMLElement {
  connectedCallback(): void {
    this.render();
    store.subscribe(() => this.render());
  }

  private render(): void {
    const dataset = store.getState();
    const counts = new Map<MappingStatus, number>(
      STATUS_ITEMS.map((item) => [item.key, 0]),
    );
    for (const result of dataset.results) {
      counts.set(result.status, (counts.get(result.status) ?? 0) + 1);
    }
    const total = dataset.results.length;
    const decided = total - (counts.get('ambiguous') ?? 0) - (counts.get('unresolved') ?? 0);

    this.innerHTML = `
      <section class="card" style="margin-top:16px">
        <h2 style="margin:0 0 12px">归一总览</h2>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px">
          <div class="stat-box">
            <span class="stat-value">${total}</span><span class="muted">业务记录总数</span>
          </div>
          ${STATUS_ITEMS.map((item) => `
            <div class="stat-box">
              <span class="stat-value badge ${item.key}">${counts.get(item.key) ?? 0}</span>
              <span class="muted">${item.label}</span>
            </div>
          `).join('')}
          <div class="stat-box">
            <span class="stat-value">${total ? Math.round((decided / total) * 100) : 0}%</span>
            <span class="muted">已确定比例</span>
          </div>
        </div>
        <p class="muted" style="margin:12px 0 0;font-size:12px">
          变更边（旧代码→新代码）共 ${dataset.edges.length} 条；
          历史快照记录 ${dataset.history.length} 行；现行代码 ${dataset.current.length} 行。
        </p>
      </section>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'stats-dashboard': StatsDashboard;
  }
}
