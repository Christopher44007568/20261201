import { clear, el } from './dom.js';
import type { ConflictGroup, ExtractionHit } from '../types.js';

export interface ResultPanelHandlers {
  onDecision: (hitId: string, decision: 'confirmed' | 'rejected') => void;
}

export interface ResultView {
  updateSummary: (summary: SummaryState) => void;
}

const resultViews = new WeakMap<HTMLElement, ResultView>();

export interface SummaryState {
  total: number;
  confirmed: number;
  rejected: number;
  pending: number;
  cancelled: boolean;
  elapsedMs: number;
}

export function renderResultPanel(
  container: HTMLElement,
  hits: ExtractionHit[],
  groups: ConflictGroup[],
  summary: SummaryState,
  handlers: ResultPanelHandlers,
): void {
  clear(container);
  const summaryBar = el('div', { class: 'summary-bar' });
  const tableHost = el('div', { class: 'table-host' });
  const conflictHost = el('div', { class: 'conflict-host' });
  container.append(summaryBar, tableHost, conflictHost);

  const updateSummary = (state: SummaryState): void => {
    clear(summaryBar);
    summaryBar.append(
      el('span', { text: `命中 ${state.total}` }),
      el('span', { class: 'ok', text: `确认 ${state.confirmed}` }),
      el('span', { class: 'bad', text: `驳回 ${state.rejected}` }),
      el('span', { class: 'warn', text: `待裁决 ${state.pending}` }),
      el('span', { text: `${state.elapsedMs} ms` }),
      el('span', {
        class: state.cancelled ? 'bad' : 'ok',
        text: state.cancelled ? '已取消' : '运行完成',
      }),
    );
  };
  updateSummary(summary);

  renderHitTable(tableHost, hits, handlers);
  renderConflictGroups(conflictHost, groups, handlers);

  resultViews.set(container, { updateSummary });
}

export function refreshSummary(container: HTMLElement, state: SummaryState): void {
  resultViews.get(container)?.updateSummary(state);
}

function renderHitTable(
  host: HTMLElement,
  hits: ExtractionHit[],
  handlers: ResultPanelHandlers,
): void {
  clear(host);
  if (hits.length === 0) {
    host.append(el('p', { class: 'empty', text: '尚无命中结果。' }));
    return;
  }
  const rows = hits.map((hit) =>
    el('tr', { class: `decision-${hit.decision}` },
      el('td', { text: hit.label }),
      el('td', { text: hit.docName }),
      el('td', { text: `${hit.start.line + 1}:${hit.start.column + 1}` }),
      el('td', { class: 'mono', text: hit.match }),
      el('td', { class: 'evidence', text: hit.evidence }),
      el('td', { text: `P${hit.priority}` }),
      el('td', { text: decisionText(hit) }),
      el('td', {},
        el('button', {
          class: 'ghost mini',
          text: '确认',
          onclick: () => handlers.onDecision(hit.id, 'confirmed'),
        }),
        el('button', {
          class: 'ghost mini',
          text: '驳回',
          onclick: () => handlers.onDecision(hit.id, 'rejected'),
        }),
      ),
    ),
  );
  host.append(
    el('table', { class: 'hit-table' },
      el('thead', {}, el('tr', {},
        ...['标签', '文档', '行:列', '匹配', '证据', '优先级', '状态', '操作'].map((head) =>
          el('th', { text: head }),
        ),
      )),
      el('tbody', {}, ...rows),
    ),
  );
}

function renderConflictGroups(
  host: HTMLElement,
  groups: ConflictGroup[],
  handlers: ResultPanelHandlers,
): void {
  clear(host);
  if (groups.length === 0) {
    host.append(el('p', { class: 'empty', text: '没有区间重叠的冲突命中。' }));
    return;
  }
  host.append(el('h2', { text: `冲突并排确认 (${groups.length})` }));
  for (const group of groups) {
    const cards = group.hits.map((hit) =>
      el('div', { class: `conflict-card decision-${hit.decision}` },
        el('div', { class: 'conflict-head' },
          el('strong', { text: hit.label }),
          el('span', { text: `P${hit.priority} · ${decisionText(hit)}` }),
        ),
        el('div', { class: 'mono', text: `${hit.docName} @ ${hit.start.line + 1}:${hit.start.column + 1}` }),
        el('div', { class: 'mono match', text: hit.match }),
        el('div', { class: 'evidence', text: hit.evidence }),
        el('div', { class: 'conflict-actions' },
          el('button', {
            class: 'primary mini',
            text: '采用',
            onclick: () => handlers.onDecision(hit.id, 'confirmed'),
          }),
          el('button', {
            class: 'ghost mini',
            text: '驳回',
            onclick: () => handlers.onDecision(hit.id, 'rejected'),
          }),
        ),
      ),
    );
    host.append(el('div', { class: 'conflict-group' }, ...cards));
  }
}

function decisionText(hit: ExtractionHit): string {
  if (hit.decision === 'confirmed') {
    return hit.conflictGroup ? '已采用' : '自动确认';
  }
  if (hit.decision === 'rejected') {
    return '已驳回';
  }
  return '待裁决';
}
