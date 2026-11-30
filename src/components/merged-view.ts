/** 合并结果预览：按页分组，标注每句来源。 */
import { buildMerged } from '../merge.js';
import type { MergeStore } from '../store.js';
import { clear, el } from './helpers.js';

export class MergedView extends HTMLElement {
  private store?: MergeStore;

  connectedCallback(): void {
    this.className = 'panel merged-view';
  }

  bind(store: MergeStore): void {
    this.store = store;
    store.subscribe(() => this.render());
    this.render();
  }

  private render(): void {
    if (!this.store) return;
    clear(this);
    this.append(el('h2', null, '合并结果预览'));
    const merged = buildMerged(this.store.rows, this.store.decisions);
    let page = -1;
    let paraOpen = false;
    let container: HTMLElement | null = null;
    for (const s of merged) {
      if (s.page !== page) {
        page = s.page;
        paraOpen = false;
        this.append(el('div', 'page-marker', `—— 第 ${page} 页 ——`));
      }
      if (s.paraStart || !paraOpen || !container) {
        container = el('p', 'merged-para');
        this.append(container);
        paraOpen = true;
      }
      const span = el('span', `merged-sent src-${s.source}`);
      span.title = `来源：${s.source === 'A' ? '甲' : '乙'} · ${s.speaker}`;
      span.textContent = s.text;
      container.append(el('span', 'speaker-tag', `【${s.speaker}】`));
      container.append(span);
    }
    const legend = el('p', 'muted', '句色标注来源：深色=甲，蓝色=乙。');
    this.append(legend);
  }
}

customElements.define('tm-merged', MergedView);
