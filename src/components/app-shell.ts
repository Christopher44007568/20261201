/** 应用外壳：工具栏 + 各面板装配。 */
import type { MergeStore } from '../store.js';
import type { Citation, Transcript } from '../types.js';
import { el } from './helpers.js';
import type { AlignmentList } from './alignment-list.js';
import type { ImpactPanel } from './impact-panel.js';
import type { MergedView } from './merged-view.js';
import type { StatsPanel } from './stats-panel.js';

export class AppShell extends HTMLElement {
  connectedCallback(): void {
    this.className = 'app-shell';
  }

  bind(
    store: MergeStore,
    a: Transcript,
    b: Transcript,
    citations: Citation[],
  ): void {
    const toolbar = el('div', 'toolbar');
    const title = el('h1', null, '多版本档案转录合并');
    const subtitle = el(
      'div',
      'subtitle',
      `基线：${a.label} ｜ 对照：${b.label} ｜ 全部数据仅保存在本机浏览器`,
    );
    const actions = el('div', 'actions');

    const undoBtn = el('button', 'btn', '撤销') as HTMLButtonElement;
    undoBtn.type = 'button';
    undoBtn.addEventListener('click', () => store.undo());

    const saveBtn = el('button', 'btn primary', '保存合并') as HTMLButtonElement;
    saveBtn.type = 'button';
    saveBtn.addEventListener('click', () => store.save());

    const cancelBtn = el('button', 'btn danger', '取消合并') as HTMLButtonElement;
    cancelBtn.type = 'button';
    cancelBtn.title = '放弃未保存的修改，恢复到最后保存的选择状态';
    cancelBtn.addEventListener('click', () => {
      if (confirm('取消合并将放弃所有未保存的修改，恢复到最后保存的状态。确定？')) {
        store.cancelMerge();
      }
    });

    const dirtyBadge = el('span', 'badge dirty', '有未保存修改');
    actions.append(undoBtn, saveBtn, cancelBtn, dirtyBadge);
    toolbar.append(title, subtitle, actions);
    this.append(toolbar);

    const stats = document.createElement('tm-stats') as StatsPanel;
    const alignment = document.createElement('tm-alignment') as AlignmentList;
    const impact = document.createElement('tm-impact') as ImpactPanel;
    const merged = document.createElement('tm-merged') as MergedView;

    const main = el('div', 'layout');
    const left = el('div', 'col col-main');
    left.append(alignment);
    const right = el('div', 'col col-side');
    right.append(stats, impact, merged);
    main.append(left, right);
    this.append(main);

    stats.bind(store);
    alignment.bind(store);
    impact.bind(store, a, citations);
    merged.bind(store);

    store.subscribe(() => {
      undoBtn.disabled = !store.canUndo;
      saveBtn.disabled = !store.dirty;
      cancelBtn.disabled = !store.dirty;
      dirtyBadge.style.visibility = store.dirty ? 'visible' : 'hidden';
    });
    undoBtn.disabled = !store.canUndo;
    saveBtn.disabled = true;
    cancelBtn.disabled = true;
    dirtyBadge.style.visibility = 'hidden';
  }
}

customElements.define('tm-app', AppShell);
