import type { GroupEvaluation, RecordGroup, SourceRecord } from '../types';
import {
  DERIVED_DEFINITIONS,
  fieldById,
} from '../data/schema';
import { escapeHtml, sourceShort } from './utils';

function recordSourceClass(record: SourceRecord): string {
  return `record-chip record-chip--${record.source}`;
}

export class MergeWorkspace extends HTMLElement {
  private evaluation: GroupEvaluation | null = null;
  private activeFieldId: string | null = null;

  connectedCallback(): void {
    this.addEventListener('click', this.handleClick);
    this.render();
  }

  disconnectedCallback(): void {
    this.removeEventListener('click', this.handleClick);
  }

  setData(evaluation: GroupEvaluation, activeFieldId: string | null): void {
    this.evaluation = evaluation;
    this.activeFieldId = activeFieldId;
    this.render();
  }

  private handleClick = (event: Event): void => {
    const field = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-field-id]',
    );
    if (field) {
      this.dispatchEvent(
        new CustomEvent<string>('field-open', {
          detail: field.dataset.fieldId ?? '',
          bubbles: true,
          composed: true,
        }),
      );
      return;
    }
    const action = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-action="confirm-merge"]',
    );
    if (action && !action.hasAttribute('disabled')) {
      this.dispatchEvent(
        new CustomEvent('confirm-merge', { bubbles: true, composed: true }),
      );
    }
  };

  private renderSourceColumn(
    label: string,
    records: SourceRecord[],
    tone: string,
  ): string {
    return `
      <div class="source-column source-column--${tone}">
        <div class="source-column__head">
          <span>${label}</span>
          <b>${records.length}</b>
        </div>
        <div class="source-column__rows">
          ${
            records.length
              ? records
                  .map(
                    (record) => `
                      <button class="${recordSourceClass(record)}" data-record-id="${record.id}" title="查看来源行">
                        <span>${record.id}</span>
                        <i>行 ${record.row}</i>
                      </button>`,
                  )
                  .join('')
              : '<span class="source-empty">无记录</span>'
          }
        </div>
      </div>`;
  }

  private headerHtml(group: RecordGroup, evaluation: GroupEvaluation): string {
    const confirmed = evaluation.fields.filter(
      (field) => field.status === 'resolved',
    ).length;
    const relation =
      group.a.length > 1 && group.b.length > 1
        ? '多对多'
        : group.a.length > 1 || group.b.length > 1
          ? '一对多'
          : '一对一';
    return `
      <header class="workspace-head">
        <div class="workspace-head__key">
          <p class="eyebrow">MERGE GROUP · ${group.id}</p>
          <h2>${escapeHtml(group.keyValues.join(' / '))}</h2>
          <p>${relation} · ${group.allRecords.length} 条来源记录 · ${confirmed}/${evaluation.fields.length} 字段已确认</p>
        </div>
        <div class="merge-gate ${evaluation.complete ? 'is-ready' : 'is-blocked'}">
          <div>
            <span>${evaluation.complete ? '合并约束通过' : '合并已阻断'}</span>
            <b>${evaluation.complete ? 'READY' : `${evaluation.blockers.length} 项待处理`}</b>
          </div>
          <button
            class="confirm-button"
            data-action="confirm-merge"
            ${evaluation.complete ? '' : 'disabled'}
            title="${escapeHtml(evaluation.blockers.join('；') || '所有约束已满足')}"
          >
            ${evaluation.complete ? '确认合并' : '锁定中'}
          </button>
        </div>
      </header>
      <div class="source-columns">
        ${this.renderSourceColumn('基线', group.baseline, 'baseline')}
        ${this.renderSourceColumn('来源 A', group.a, 'a')}
        ${this.renderSourceColumn('来源 B', group.b, 'b')}
      </div>
    `;
  }

  private fieldRowHtml(
    resolution: GroupEvaluation['fields'][number],
    conflictCount: number,
  ): string {
    const active = resolution.field.id === this.activeFieldId;
    const selected = resolution.selectedOptions;
    return `
      <button
        class="field-row ${active ? 'is-active' : ''} is-${resolution.status}"
        data-field-id="${resolution.field.id}"
        aria-pressed="${active}"
      >
        <span class="field-name">
          <span>
            ${escapeHtml(resolution.field.label)}
            ${resolution.field.required ? '<i class="required-dot" title="必填"></i>' : ''}
          </span>
          <small>${escapeHtml(resolution.field.type)}${resolution.field.keyDependent ? ' · 键依赖' : ''}</small>
        </span>
        <span class="field-value">
          ${resolution.status === 'empty' ? '<em>尚未选择来源</em>' : escapeHtml(resolution.value)}
          ${
            resolution.issues.length
              ? `<small class="field-issue">${escapeHtml(resolution.issues[0])}</small>`
              : ''
          }
        </span>
        <span class="field-source">
          ${
            selected.length
              ? selected
                  .map(
                    (option) =>
                      `<i class="source-chip source-chip--${option.record.source}">${sourceShort(option.record.source)} · ${option.record.id}</i>`,
                  )
                  .join('')
              : '<i class="source-chip source-chip--muted">未定位</i>'
          }
        </span>
        <span class="field-state">
          ${
            resolution.status === 'resolved'
              ? '<i class="state-pill is-ok">已确认</i>'
              : resolution.status === 'invalid'
                ? '<i class="state-pill is-error">无效</i>'
                : conflictCount
                  ? `<i class="state-pill is-conflict">${conflictCount} 值冲突</i>`
                  : '<i class="state-pill">待确认</i>'
          }
          <span class="row-arrow">›</span>
        </span>
      </button>`;
  }

  private render(): void {
    if (!this.evaluation) {
      this.innerHTML = '<section class="workspace panel empty-workspace">正在加载本地记录…</section>';
      return;
    }

    const { group, unresolvedConflicts, derived } = this.evaluation;
    this.innerHTML = `
      <section class="workspace panel" aria-labelledby="merge-title">
        ${this.headerHtml(group, this.evaluation)}
        ${
          this.evaluation.blockers.length
            ? `<div class="blocker-note">
                <span>约束引擎</span>
                <p>${escapeHtml(this.evaluation.blockers[0])}</p>
                <b>${this.evaluation.blockers.length}</b>
              </div>`
            : ''
        }
        <div class="field-table-head" aria-hidden="true">
          <span>字段</span><span>合并值</span><span>已选来源</span><span>状态</span>
        </div>
        <div class="field-list">
          ${this.evaluation.fields
            .map((resolution) => {
              const conflict = unresolvedConflicts.find(
                (item) => item.fieldId === resolution.field.id,
              );
              return this.fieldRowHtml(
                resolution,
                conflict?.values.length ?? 0,
              );
            })
            .join('')}
        </div>
        <div class="derived-block">
          <div class="derived-block__head">
            <span class="eyebrow">DERIVED VALUES</span>
            <p>随字段选择实时重算，不接受独立选源。</p>
          </div>
          ${DERIVED_DEFINITIONS.map(
            (definition) => `
              <div class="derived-row">
                <span>${escapeHtml(definition.label)}</span>
                <strong>${escapeHtml(derived[definition.id])}</strong>
                <small>${definition.dependsOn
                  .map((fieldId) => fieldById(fieldId)?.label ?? fieldId)
                  .join(' + ')}</small>
              </div>`,
          ).join('')}
        </div>
      </section>
    `;
  }
}

customElements.define('merge-workspace', MergeWorkspace);
