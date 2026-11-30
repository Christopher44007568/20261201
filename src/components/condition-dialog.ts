import { LitElement, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { icon } from '../icons';
import type { ConditionalBlock, ManualModel } from '../types';

@customElement('condition-dialog')
export class ConditionDialog extends LitElement {
  @property({ type: Boolean }) open = false;
  @property({ attribute: false }) models: ManualModel[] = [];
  @property({ attribute: false }) condition: ConditionalBlock | null = null;
  @property() chapterTitle = '';
  @property() defaultModelId = '';

  private titleValue = '';
  private bodyValue = '';
  private selected: string[] = [];
  private error = '';

  protected createRenderRoot() {
    return this;
  }

  willUpdate(changed: Map<PropertyKey, unknown>) {
    if (changed.has('open') && this.open) this.loadForm();
    if (changed.has('condition') && this.open) this.loadForm();
  }

  private loadForm() {
    this.titleValue = this.condition?.title ?? '';
    this.bodyValue = this.condition?.body ?? '';
    this.selected = this.condition
      ? [...this.condition.models]
      : this.defaultModelId
        ? [this.defaultModelId]
        : [];
    this.error = '';
    this.requestUpdate();
  }

  private close() {
    this.dispatchEvent(
      new CustomEvent('close-condition', { bubbles: true, composed: true }),
    );
  }

  private toggleModel(id: string) {
    this.selected = this.selected.includes(id)
      ? this.selected.filter((item) => item !== id)
      : [...this.selected, id];
    this.error = '';
    this.requestUpdate();
  }

  private save() {
    if (!this.titleValue.trim()) {
      this.error = '请填写条件片段标题';
      return;
    }
    if (!this.bodyValue.trim()) {
      this.error = '请填写条件片段内容';
      return;
    }
    if (!this.selected.length) {
      this.error = '至少选择一个适用型号';
      return;
    }
    this.dispatchEvent(
      new CustomEvent('save-condition', {
        detail: {
          id: this.condition?.id,
          title: this.titleValue.trim(),
          body: this.bodyValue.trim(),
          models: this.selected,
        },
        bubbles: true,
        composed: true,
      }),
    );
  }

  render() {
    if (!this.open) return null;
    return html`
      <div
        class="modal-backdrop"
        @mousedown=${(event: MouseEvent) => {
          if (event.target === event.currentTarget) this.close();
        }}
      >
        <section class="modal" role="dialog" aria-modal="true" aria-label="条件片段">
          <header class="modal-head">
            <span class="modal-icon">${icon('condition', 17)}</span>
            <div class="modal-title-wrap">
              <h2 class="modal-title">
                ${this.condition ? '编辑条件片段' : '插入条件片段'}
              </h2>
              <p class="modal-subtitle">
                仅当展开型号匹配时显示。基础章节仍会在所有型号中复用。
              </p>
            </div>
            <button class="modal-close" aria-label="关闭" @click=${this.close}>
              ${icon('close', 16)}
            </button>
          </header>
          <div class="modal-body">
            <div class="form-field">
              <label class="form-label">
                片段标题 <span class="required">*</span>
                <span class="form-hint">插入至 ${this.chapterTitle}</span>
              </label>
              <input
                class="text-input"
                .value=${this.titleValue}
                placeholder="例如：专业版电池维护"
                @input=${(event: Event) => {
                  this.titleValue = (event.target as HTMLInputElement).value;
                }}
              />
            </div>
            <div class="form-field">
              <label class="form-label">
                片段内容 <span class="required">*</span>
                <span class="form-hint">${this.bodyValue.length} 字符</span>
              </label>
              <textarea
                class="text-area"
                .value=${this.bodyValue}
                placeholder="填写仅对指定型号适用的操作说明、参数或注意事项…"
                @input=${(event: Event) => {
                  this.bodyValue = (event.target as HTMLTextAreaElement).value;
                  this.requestUpdate();
                }}
              ></textarea>
            </div>
            <div class="form-field">
              <label class="form-label">
                适用型号 <span class="required">*</span>
                <span class="form-hint">满足任一型号即显示</span>
              </label>
              <div class="model-checks">
                ${this.models.map((model) => {
                  const checked = this.selected.includes(model.id);
                  return html`
                    <button
                      class="model-check ${checked ? 'checked' : ''}"
                      style="--model-color:${model.color};--model-tint:${model.tint}"
                      @click=${() => this.toggleModel(model.id)}
                    >
                      <span class="check-box">
                        ${checked ? icon('check', 10, 2.4) : ''}
                      </span>
                      <span class="check-copy">
                        <strong>${model.name}</strong>
                        <span>${model.code} · ${model.revision}</span>
                      </span>
                    </button>
                  `;
                })}
              </div>
              ${!this.models.length
                ? html`<div class="form-note">
                    ${icon('warning', 12)} 当前没有型号，请先在型号管理中添加。
                  </div>`
                : ''}
            </div>
            <div class="form-note">
              ${icon('sparkles', 12)}
              条件片段会参与章节展开，但不会占用独立章节编号。移除目标型号后，片段将立即标记为不可达。
            </div>
          </div>
          <footer class="modal-footer">
            ${this.error
              ? html`<span class="modal-error">${this.error}</span>`
              : html`<span class="modal-footer-spacer"></span>`}
            <button class="btn" @click=${this.close}>取消</button>
            <button class="btn primary" @click=${this.save}>
              ${icon(this.condition ? 'check' : 'plus', 13)}
              ${this.condition ? '保存规则' : '插入片段'}
            </button>
          </footer>
        </section>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'condition-dialog': ConditionDialog;
  }
}
