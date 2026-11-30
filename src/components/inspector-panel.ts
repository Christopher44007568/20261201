import type {
  FieldDefinition,
  GroupEvaluation,
  SourceOption,
} from '../types';
import {
  DERIVED_DEFINITIONS,
  FIELD_DEFINITIONS,
  fieldById,
  lookupReference,
} from '../data/schema';
import {
  dependentFieldLabels,
  derivedForField,
  optionAvailability,
  optionsForGroup,
  referenceIssue,
} from '../core/merge-engine';
import { escapeHtml, sourceName } from './utils';

export class InspectorPanel extends HTMLElement {
  private evaluation: GroupEvaluation | null = null;
  private activeFieldId: string | null = null;
  private notice = '';
  private staleCount = 0;

  connectedCallback(): void {
    this.addEventListener('click', this.handleClick);
    this.render();
  }

  disconnectedCallback(): void {
    this.removeEventListener('click', this.handleClick);
  }

  setData(
    evaluation: GroupEvaluation,
    activeFieldId: string | null,
    notice: string,
    staleCount: number,
  ): void {
    this.evaluation = evaluation;
    this.activeFieldId = activeFieldId;
    this.notice = notice;
    this.staleCount = staleCount;
    this.render();
  }

  private handleClick = (event: Event): void => {
    const optionButton = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-option-id]',
    );
    if (optionButton && !optionButton.hasAttribute('disabled')) {
      this.dispatchEvent(
        new CustomEvent('option-pick', {
          detail: {
            fieldId: optionButton.dataset.fieldId,
            optionId: optionButton.dataset.optionId,
          },
          bubbles: true,
          composed: true,
        }),
      );
      return;
    }
    const action = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-action]',
    );
    if (!action) return;
    if (action.dataset.action === 'field-clear') {
      this.dispatchEvent(
        new CustomEvent('field-clear', {
          detail: { fieldId: action.dataset.fieldId },
          bubbles: true,
          composed: true,
        }),
      );
    }
    if (action.dataset.action === 'close-field') {
      this.dispatchEvent(
        new CustomEvent('close-field', { bubbles: true, composed: true }),
      );
    }
    if (action.dataset.action === 'open-field') {
      this.dispatchEvent(
        new CustomEvent('field-open', {
          detail: action.dataset.fieldId ?? '',
          bubbles: true,
          composed: true,
        }),
      );
    }
  };

  private optionHtml(
    field: FieldDefinition,
    option: SourceOption,
    selected: boolean,
  ): string {
    if (!this.evaluation) return '';
    const availability = optionAvailability(
      this.evaluation.group,
      field,
      option,
      { [this.evaluation.group.membership]: this.evaluation.decisions },
    );
    const reference = lookupReference(option.lookup, option.ref);
    const refIssue = referenceIssue(this.evaluation.group, option);
    return `
      <button
        class="option-card ${selected ? 'is-selected' : ''} ${!availability.allowed ? 'is-disabled' : ''}"
        data-field-id="${field.id}"
        data-option-id="${option.id}"
        ${!availability.allowed && !selected ? 'disabled' : ''}
      >
        <span class="option-check">${selected ? '✓' : ''}</span>
        <span class="option-card__value">${escapeHtml(option.value)}</span>
        <span class="option-card__place">
          ${escapeHtml(option.location)}
          <i>${escapeHtml(option.fieldPath)}</i>
        </span>
        ${
          reference
            ? `<span class="option-ref">引用 · ${escapeHtml(reference.id)} · ${escapeHtml(reference.detail)}</span>`
            : ''
        }
        ${
          refIssue
            ? `<span class="option-block">${escapeHtml(refIssue)}</span>`
            : availability.reasons.length
              ? `<span class="option-block">${escapeHtml(availability.reasons[0])}</span>`
              : ''
        }
      </button>`;
  }

  private fieldDetailHtml(field: FieldDefinition): string {
    if (!this.evaluation) return '';
    const resolution = this.evaluation.fields.find(
      (item) => item.field.id === field.id,
    );
    if (!resolution) return '';
    const options = optionsForGroup(this.evaluation.group, field.id);
    const selectedIds = new Set(
      resolution.selectedOptions.map((option) => option.id),
    );
    const sources = ['baseline', 'a', 'b'] as const;
    const relatedDerived = derivedForField(field.id);
    const relatedFields = dependentFieldLabels(field.id);

    return `
      <div class="inspector-detail">
        <div class="inspector-title">
          <button class="icon-button" data-action="close-field" aria-label="关闭字段审阅">×</button>
          <p class="eyebrow">FIELD RESOLUTION</p>
          <h2>${escapeHtml(field.label)}</h2>
          <p>${escapeHtml(field.description)}</p>
        </div>
        <div class="dependency-strip">
          ${
            field.required
              ? '<span class="dep-chip is-required">必填</span>'
              : ''
          }
          ${
            field.keyDependent
              ? '<span class="dep-chip is-key">主键依赖</span>'
              : ''
          }
          ${
            relatedFields.length
              ? `<span class="dep-chip">关系 · ${escapeHtml(relatedFields.join(' / '))}</span>`
              : ''
          }
          ${
            relatedDerived.length
              ? `<span class="dep-chip is-derived">派生 · ${escapeHtml(relatedDerived.map((item) => item.label).join(' / '))}</span>`
              : ''
          }
        </div>
        ${
          resolution.status === 'resolved'
            ? `<div class="current-selection">
                <span>当前合并值</span>
                <strong>${escapeHtml(resolution.value)}</strong>
                <button class="text-button text-button--danger" data-action="field-clear" data-field-id="${field.id}">撤销本字段</button>
              </div>`
            : ''
        }
        ${
          resolution.issues.length
            ? `<div class="issue-box">${resolution.issues
                .map((issue) => `<p>${escapeHtml(issue)}</p>`)
                .join('')}</div>`
            : ''
        }
        <div class="candidate-list">
          ${sources
            .map((source) => {
              const sourceOptions = options.filter(
                (option) => option.record.source === source,
              );
              return `
                <section class="candidate-source candidate-source--${source}">
                  <div class="candidate-source__head">
                    <span>${sourceName(source)}</span>
                    <b>${sourceOptions.length}</b>
                  </div>
                  ${
                    sourceOptions.length
                      ? sourceOptions
                          .map((option) =>
                            this.optionHtml(
                              field,
                              option,
                              selectedIds.has(option.id),
                            ),
                          )
                          .join('')
                      : '<p class="source-empty">该来源无可选值</p>'
                  }
                </section>`;
            })
            .join('')}
        </div>
        <p class="isolation-note">
          <span>隔离承诺</span>
          撤销或替换本字段不会清空其他已确认字段；冲突会保留并重新校验。
        </p>
      </div>`;
  }

  private overviewHtml(): string {
    if (!this.evaluation) return '';
    const refs = this.evaluation.fields.flatMap((resolution) =>
      resolution.selectedOptions
        .filter((option) => Boolean(option.ref))
        .map((option) => ({
          field: resolution.field.label,
          entry: lookupReference(option.lookup, option.ref),
          option,
        })),
    );
    return `
      <div class="inspector-overview">
        <div class="inspector-title inspector-title--overview">
          <p class="eyebrow">DEPENDENCY LEDGER</p>
          <h2>依赖与冲突台账</h2>
          <p>选择左侧字段查看来源候选。系统持续校验派生关系、引用和冲突域。</p>
        </div>
        ${
          this.notice
            ? `<div class="notice-box"><span>最近操作</span><p>${escapeHtml(this.notice)}</p></div>`
            : ''
        }
        <section class="overview-section">
          <div class="section-label"><span>合并阻断</span><b>${this.evaluation.blockers.length}</b></div>
          ${
            this.evaluation.blockers.length
              ? `<ul class="blocker-list">${this.evaluation.blockers
                  .slice(0, 6)
                  .map((blocker) => `<li>${escapeHtml(blocker)}</li>`)
                  .join('')}</ul>`
              : '<p class="empty-copy">约束全部满足，可确认合并。</p>'
          }
        </section>
        <section class="overview-section">
          <div class="section-label"><span>未解决冲突</span><b>${this.evaluation.unresolvedConflicts.length}</b></div>
          <div class="conflict-mini-list">
            ${this.evaluation.unresolvedConflicts
              .slice(0, 7)
              .map(
                (conflict) => `
                  <button data-action="open-field" data-field-id="${conflict.fieldId}">
                    <span>${escapeHtml(conflict.fieldLabel)}</span>
                    <i>${conflict.values.length} 个值</i>
                    <b>${conflict.values
                      .slice(0, 2)
                      .map((value) => escapeHtml(value.value))
                      .join(' / ')}</b>
                  </button>`,
              )
              .join('')}
          </div>
        </section>
        <section class="overview-section">
          <div class="section-label"><span>派生追踪</span><b>${DERIVED_DEFINITIONS.length}</b></div>
          <div class="derived-mini-list">
            ${DERIVED_DEFINITIONS.map(
              (definition) => `
                <div>
                  <span>${escapeHtml(definition.label)}</span>
                  <strong>${escapeHtml(this.evaluation?.derived[definition.id])}</strong>
                  <small>${escapeHtml(definition.formula)}</small>
                </div>`,
            ).join('')}
          </div>
        </section>
        <section class="overview-section">
          <div class="section-label"><span>引用关系</span><b>${refs.length}</b></div>
          ${
            refs.length
              ? `<div class="ref-list">${refs
                  .map(
                    (item) => `
                      <div>
                        <span>${escapeHtml(item.field)}</span>
                        <strong>${escapeHtml(item.entry?.label ?? item.option.ref)}</strong>
                        <small>${escapeHtml(item.entry?.detail ?? '未解析')}</small>
                      </div>`,
                  )
                  .join('')}</div>`
              : '<p class="empty-copy">选择地址或负责人后显示解析结果。</p>'
          }
        </section>
        ${
          this.staleCount
            ? `<div class="stale-box"><span>${this.staleCount} 项历史选择已失效</span><p>导出文件保留其原来源位置、旧键值与失效原因。</p></div>`
            : ''
        }
      </div>`;
  }

  private render(): void {
    if (!this.evaluation) {
      this.innerHTML = '<aside class="inspector panel">正在加载依赖台账…</aside>';
      return;
    }
    const field = this.activeFieldId
      ? fieldById(this.activeFieldId)
      : undefined;
    this.innerHTML = `
      <aside class="inspector panel" aria-label="字段来源与依赖审阅">
        ${
          field
            ? this.fieldDetailHtml(field)
            : this.overviewHtml()
        }
        <div class="inspector-toolbar" aria-hidden="true">
          <span>${FIELD_DEFINITIONS.length} 个合并字段</span>
          <span>本地校验</span>
        </div>
      </aside>
    `;
  }
}

customElements.define('inspector-panel', InspectorPanel);
