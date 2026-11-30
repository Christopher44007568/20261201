import type { KeyMapping, KeyPart } from '../types';
import {
  DEFAULT_MAPPING,
  KEY_FIELD_OPTIONS,
  SOURCES,
} from '../data/schema';
import { escapeHtml, sourceName } from './utils';

const PORTAL_MAPPING: KeyMapping = {
  parts: [
    {
      id: 'customer',
      label: '门户编码',
      baselineField: 'portalCode',
      aField: 'portalId',
      bField: 'portalId',
    },
    { ...DEFAULT_MAPPING.parts[1] },
  ],
};

export class KeyMappingPanel extends HTMLElement {
  private draft: KeyMapping = structuredClone(DEFAULT_MAPPING);
  private groupCount = 0;
  private rowCounts = { baseline: 0, a: 0, b: 0 };
  private notice = '';
  private staleCount = 0;

  connectedCallback(): void {
    this.addEventListener('click', this.handleClick);
    this.addEventListener('change', this.handleChange);
    this.render();
  }

  disconnectedCallback(): void {
    this.removeEventListener('click', this.handleClick);
    this.removeEventListener('change', this.handleChange);
  }

  setData(
    mapping: KeyMapping,
    groupCount: number,
    rowCounts: { baseline: number; a: number; b: number },
    notice: string,
    staleCount: number,
  ): void {
    this.draft = structuredClone(mapping);
    this.groupCount = groupCount;
    this.rowCounts = rowCounts;
    this.notice = notice;
    this.staleCount = staleCount;
    this.render();
  }

  private handleClick = (event: Event): void => {
    const target = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-action]',
    );
    if (!target) return;
    const action = target.dataset.action;

    if (action === 'preset-default') {
      this.draft = structuredClone(DEFAULT_MAPPING);
      this.render();
    }
    if (action === 'preset-portal') {
      this.draft = structuredClone(PORTAL_MAPPING);
      this.render();
    }
    if (action === 'key-mode') {
      const mode = target.dataset.mode;
      if (mode === 'single') {
        this.draft = { parts: [this.draft.parts[0]] };
      } else if (this.draft.parts.length === 1) {
        this.draft = {
          parts: [this.draft.parts[0], { ...DEFAULT_MAPPING.parts[1] }],
        };
      }
      this.render();
    }
    if (action === 'apply-mapping') {
      this.dispatchEvent(
        new CustomEvent<{ mapping: KeyMapping }>('mapping-apply', {
          detail: { mapping: structuredClone(this.draft) },
          bubbles: true,
          composed: true,
        }),
      );
    }
    if (action === 'show-stale') {
      this.dispatchEvent(
        new CustomEvent('show-export', { bubbles: true, composed: true }),
      );
    }
  };

  private handleChange = (event: Event): void => {
    const select = (event.target as HTMLElement).closest<HTMLSelectElement>(
      'select[data-source][data-part]',
    );
    if (!select) return;
    const partIndex = Number(select.dataset.part);
    const source = select.dataset.source as 'baseline' | 'a' | 'b';
    const part = this.draft.parts[partIndex];
    if (!part) return;
    if (source === 'baseline') part.baselineField = select.value;
    if (source === 'a') part.aField = select.value;
    if (source === 'b') part.bField = select.value;
    this.render();
  };

  private renderSelect(
    part: KeyPart,
    index: number,
    source: 'baseline' | 'a' | 'b',
  ): string {
    const actual =
      source === 'baseline'
        ? part.baselineField
        : source === 'a'
          ? part.aField
          : part.bField;
    return `
      <label class="key-select key-select--${source}">
        <span>${escapeHtml(SOURCES[source].short)}</span>
        <select data-part="${index}" data-source="${source}" aria-label="${sourceName(source)} 键字段">
          ${KEY_FIELD_OPTIONS[source]
            .map(
              (field) => `
                <option value="${field.id}" ${field.id === actual ? 'selected' : ''}>
                  ${escapeHtml(field.label)} · ${escapeHtml(field.sample)}
                </option>`,
            )
            .join('')}
        </select>
      </label>`;
  }

  private render(): void {
    const isCompound = this.draft.parts.length > 1;
    const totalRows =
      this.rowCounts.baseline + this.rowCounts.a + this.rowCounts.b;
    this.innerHTML = `
      <section class="panel mapping-panel" aria-labelledby="mapping-title">
        <div class="panel-heading">
          <div>
            <p class="eyebrow">ALIGNMENT 01</p>
            <h2 id="mapping-title">业务主键映射</h2>
          </div>
          <span class="count-badge">${this.groupCount} 组</span>
        </div>

        <div class="source-ledger">
          ${(['baseline', 'a', 'b'] as const)
            .map(
              (source) => `
                <div class="source-ledger__row source-ledger__row--${source}">
                  <span class="source-mark">${SOURCES[source].short}</span>
                  <div>
                    <strong>${escapeHtml(SOURCES[source].name.split(' · ')[0])}</strong>
                    <span>${escapeHtml(SOURCES[source].table)}</span>
                  </div>
                  <b>${this.rowCounts[source]}</b>
                </div>`,
            )
            .join('')}
        </div>

        <div class="mapping-controls">
          <div class="segmented" aria-label="主键结构">
            <button data-action="key-mode" data-mode="single" class="${!isCompound ? 'is-active' : ''}">单键</button>
            <button data-action="key-mode" data-mode="compound" class="${isCompound ? 'is-active' : ''}">复合键</button>
          </div>
          <span class="mapping-total">${totalRows} 行参与对齐</span>
        </div>

        <div class="key-parts">
          ${this.draft.parts
            .map(
              (part, index) => `
                <article class="key-part">
                  <div class="key-part__head">
                    <span class="key-index">KEY ${index + 1}</span>
                    <span>${escapeHtml(part.label)}</span>
                  </div>
                  <div class="key-part__fields">
                    ${this.renderSelect(part, index, 'baseline')}
                    ${this.renderSelect(part, index, 'a')}
                    ${this.renderSelect(part, index, 'b')}
                  </div>
                </article>`,
            )
            .join('')}
        </div>

        <div class="preset-row">
          <button class="text-button" data-action="preset-default">客户号 + 区域</button>
          <button class="text-button" data-action="preset-portal">门户 + 区域</button>
        </div>

        <button class="primary-button primary-button--wide" data-action="apply-mapping">
          应用映射并重新分组
          <span aria-hidden="true">↗</span>
        </button>
        ${
          this.notice
            ? `<p class="mapping-notice">${escapeHtml(this.notice)}</p>`
            : ''
        }
        ${
          this.staleCount > 0
            ? `<button class="stale-link" data-action="show-stale">${this.staleCount} 项历史选择已失效 · 导出可审计</button>`
            : ''
        }
      </section>
    `;
  }
}

customElements.define('key-mapping-panel', KeyMappingPanel);
