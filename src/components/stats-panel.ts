/** 差异统计面板：纯格式差异与内容差异分开统计。 */
import { statsOf } from '../align.js';
import type { MergeStore } from '../store.js';
import { clear, el } from './helpers.js';

export class StatsPanel extends HTMLElement {
  private store?: MergeStore;

  connectedCallback(): void {
    this.className = 'panel stats-panel';
  }

  bind(store: MergeStore): void {
    this.store = store;
    store.subscribe(() => this.render());
    this.render();
  }

  private render(): void {
    if (!this.store) return;
    const s = statsOf(this.store.rows);
    const decided = this.store.decisions.size;
    const needDecision = s.formatOnly + s.content + s.insert + s.delete + s.move;
    clear(this);
    this.append(el('h2', null, '差异统计'));
    const grid = el('div', 'stats-grid');
    const items: [string, number, string][] = [
      ['完全一致', s.identical, 'ok'],
      ['纯格式差异', s.formatOnly, 'format'],
      ['内容差异', s.content, 'content'],
      ['新增句', s.insert, 'insert'],
      ['删除句', s.delete, 'delete'],
      ['移动段', s.move, 'move'],
      ['说话人不一致', s.speakerDiff, 'attr'],
      ['页码不一致', s.pageDiff, 'attr'],
      ['不可识别变化', s.unintelligibleDiff, 'attr'],
      ['分段变化', s.segmentationDiff, 'attr'],
    ];
    for (const [label, value, cls] of items) {
      const card = el('div', `stat-card ${cls}`);
      card.append(el('div', 'stat-value', String(value)));
      card.append(el('div', 'stat-label', label));
      grid.append(card);
    }
    this.append(grid);
    this.append(
      el('div', 'decide-progress', `已作决定 ${decided} / 待决定 ${needDecision}`),
    );
  }
}

customElements.define('tm-stats', StatsPanel);
