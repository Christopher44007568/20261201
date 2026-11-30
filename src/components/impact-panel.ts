/** 页码索引影响与下游引用追踪面板。 */
import { checkCitations, pageImpacts } from '../merge.js';
import type { MergeStore } from '../store.js';
import type { Citation, Transcript } from '../types.js';
import { clear, el } from './helpers.js';

const STATUS_LABEL: Record<string, string> = {
  unchanged: '未受影响',
  'page-shifted': '页码变化',
  replaced: '文本被替换',
  removed: '目标已移除',
};

export class ImpactPanel extends HTMLElement {
  private store?: MergeStore;
  private baseline?: Transcript;
  private citations: Citation[] = [];

  connectedCallback(): void {
    this.className = 'panel impact-panel';
  }

  bind(store: MergeStore, baseline: Transcript, citations: Citation[]): void {
    this.store = store;
    this.baseline = baseline;
    this.citations = citations;
    store.subscribe(() => this.render());
    this.render();
  }

  private render(): void {
    if (!this.store || !this.baseline) return;
    clear(this);
    this.append(el('h2', null, '页码索引影响'));
    const impacts = pageImpacts(this.store.rows, this.store.decisions, this.baseline);
    if (impacts.length === 0) {
      this.append(el('p', 'muted', '当前决定下，页码索引与基线版本一致。'));
    } else {
      const table = el('table', 'impact-table');
      const head = el('tr');
      for (const h of ['页码', '页码变动句', '新增句', '移除句']) {
        head.append(el('th', null, h));
      }
      table.append(head);
      for (const p of impacts) {
        const tr = el('tr');
        tr.append(el('td', null, `第 ${p.page} 页`));
        tr.append(el('td', null, String(p.pageShifted)));
        tr.append(el('td', null, String(p.added)));
        tr.append(el('td', null, String(p.removed)));
        table.append(tr);
      }
      this.append(table);
      this.append(
        el('p', 'muted', '仅列出被改动触及的页码；未列出的页不受合并影响。'),
      );
    }
    this.append(el('h2', null, '下游引用检查'));
    const reports = checkCitations(
      this.store.rows,
      this.store.decisions,
      this.baseline,
      this.citations,
    );
    const list = el('ul', 'citation-list');
    for (const r of reports) {
      const li = el('li', `citation status-${r.status}`);
      const where =
        r.mergedPage === null ? '—' : `合并后第 ${r.mergedPage} 页`;
      li.append(
        el('span', 'citation-note', `${r.citation.note}（基线第 ${r.citation.page} 页）`),
      );
      li.append(el('span', `badge status-${r.status}`, STATUS_LABEL[r.status] ?? r.status));
      li.append(el('span', 'citation-where', where));
      list.append(li);
    }
    this.append(list);
  }
}

customElements.define('tm-impact', ImpactPanel);
