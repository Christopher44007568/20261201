/** 对齐行列表：逐句对照、选择来源、记录理由。 */
import type { AlignRow, Choice } from '../types.js';
import { effectiveChoice } from '../merge.js';
import type { MergeStore } from '../store.js';
import { ATTR_LABEL, KIND_LABEL, clear, el } from './helpers.js';

interface ChoiceOption {
  value: Choice;
  label: string;
}

function optionsFor(row: AlignRow): ChoiceOption[] {
  switch (row.kind) {
    case 'insert':
      return [
        { value: 'B', label: '保留新增' },
        { value: 'none', label: '放弃' },
      ];
    case 'delete':
      return [
        { value: 'A', label: '保留原句' },
        { value: 'none', label: '确认删除' },
      ];
    case 'move':
      return [
        { value: 'A', label: '放回原位（甲）' },
        { value: 'B', label: '采用新位置（乙）' },
      ];
    default:
      return [
        { value: 'A', label: '采用甲' },
        { value: 'B', label: '采用乙' },
      ];
  }
}

export class AlignmentList extends HTMLElement {
  private store?: MergeStore;

  connectedCallback(): void {
    this.className = 'panel alignment-list';
  }

  bind(store: MergeStore): void {
    this.store = store;
    store.subscribe(() => this.render());
    this.render();
  }

  private render(): void {
    if (!this.store) return;
    clear(this);
    this.append(el('h2', null, '逐句对齐与合并决定'));
    for (const row of this.store.rows) {
      this.append(this.renderRow(row));
    }
  }

  private renderRow(row: AlignRow): HTMLElement {
    const store = this.store!;
    const { choice, pending } = effectiveChoice(row, store.decisions);
    const card = el('div', `row row-${row.kind}`);
    card.dataset.rowId = row.id;

    const head = el('div', 'row-head');
    head.append(el('span', `badge kind-${row.kind}`, KIND_LABEL[row.kind] ?? row.kind));
    for (const a of row.attrs) {
      head.append(el('span', 'badge attr', ATTR_LABEL[a] ?? a));
    }
    if (row.kind !== 'identical' && pending) {
      head.append(el('span', 'badge pending', '待决定'));
    }
    card.append(head);

    const body = el('div', 'row-body');
    body.append(this.renderSide('甲', row.a, row.kind === 'insert'));
    body.append(this.renderSide('乙', row.b, row.kind === 'delete'));
    card.append(body);

    if (row.kind !== 'identical') {
      card.append(this.renderChoices(row, choice));
      card.append(this.renderRationale(row));
    }
    return card;
  }

  private renderSide(label: string, units: AlignRow['a'], empty: boolean): HTMLElement {
    const side = el('div', 'side');
    side.append(el('div', 'side-label', label));
    if (units.length === 0) {
      side.append(el('div', 'side-empty', empty ? '（此侧无对应内容）' : ''));
      return side;
    }
    for (const u of units) {
      const line = el('div', `unit${u.unintelligible ? ' unintelligible' : ''}`);
      const meta = el('span', 'unit-meta', `${u.speaker} · 第${u.page}页`);
      line.append(meta);
      line.append(el('span', 'unit-text', u.text));
      side.append(line);
    }
    return side;
  }

  private renderChoices(row: AlignRow, current: Choice): HTMLElement {
    const store = this.store!;
    const wrap = el('div', 'choices');
    for (const opt of optionsFor(row)) {
      const btn = el(
        'button',
        `choice-btn${current === opt.value ? ' active' : ''}`,
        opt.label,
      );
      btn.type = 'button';
      btn.addEventListener('click', () => store.setChoice(row.id, opt.value));
      wrap.append(btn);
    }
    if (store.decisions.has(row.id)) {
      const reset = el('button', 'choice-reset', '清除决定');
      reset.type = 'button';
      reset.addEventListener('click', () => store.clearDecision(row.id));
      wrap.append(reset);
    }
    return wrap;
  }

  private renderRationale(row: AlignRow): HTMLElement {
    const store = this.store!;
    const wrap = el('div', 'rationale');
    const input = el('input') as HTMLInputElement;
    input.type = 'text';
    input.placeholder = '记录此决定的理由……';
    input.value = store.decisions.get(row.id)?.rationale ?? '';
    input.addEventListener('change', () => {
      if (input.value.trim() !== '') store.setRationale(row.id, input.value.trim());
    });
    wrap.append(input);
    return wrap;
  }
}

customElements.define('tm-alignment', AlignmentList);
