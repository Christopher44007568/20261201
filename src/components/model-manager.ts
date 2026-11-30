import { LitElement, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { icon } from '../icons';
import type { ManualState } from '../types';
import { getConditionStats, getUnreachable } from '../utils';

const palette = [
  { color: '#82624f', tint: '#f0e8e1' },
  { color: '#526fa5', tint: '#e7ecf7' },
  { color: '#496c5b', tint: '#e6eee9' },
  { color: '#a2703f', tint: '#f4ecdf' },
  { color: '#8b5d79', tint: '#f2e7ee' },
];

@customElement('model-manager')
export class ModelManager extends LitElement {
  @property({ type: Boolean }) open = false;
  @property({ attribute: false }) state!: ManualState;

  private name = '';
  private shortName = '';
  private code = '';
  private error = '';

  protected createRenderRoot() {
    return this;
  }

  private close() {
    this.dispatchEvent(
      new CustomEvent('close-models', { bubbles: true, composed: true }),
    );
  }

  private emit(name: string, detail: unknown) {
    this.dispatchEvent(
      new CustomEvent(name, { detail, bubbles: true, composed: true }),
    );
  }

  private addModel() {
    const name = this.name.trim();
    const shortName = this.shortName.trim();
    const code = this.code.trim().toUpperCase();
    if (!name || !shortName || !code) {
      this.error = '请完整填写型号名称、简称与产品代码';
      this.requestUpdate();
      return;
    }
    if (
      this.state.models.some(
        (model) =>
          model.code.toLowerCase() === code.toLowerCase() ||
          model.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      this.error = '型号名称或产品代码已存在';
      this.requestUpdate();
      return;
    }
    const color = palette[this.state.models.length % palette.length];
    this.emit('add-model', {
      name,
      shortName,
      code,
      description: '新建的本地型号分支。',
      revision: 'R1',
      ...color,
    });
    this.name = '';
    this.shortName = '';
    this.code = '';
    this.error = '';
    this.requestUpdate();
  }

  private renderModelRows() {
    return this.state.models.map((model) => {
      const stats = getConditionStats(this.state, model.id);
      const targeted = this.state.chapters.reduce(
        (sum, chapter) =>
          sum +
          chapter.blocks.filter(
            (block) =>
              block.type === 'condition' && block.models.includes(model.id),
          ).length,
        0,
      );
      return html`
        <div class="manager-model">
          <span
            class="model-mark"
            style="--model-color:${model.color};--model-tint:${model.tint}"
            >${model.shortName.slice(0, 3).toUpperCase()}</span
          >
          <div class="manager-model-copy">
            <strong>${model.name} <span class="title-chip">${model.revision}</span></strong>
            <p>${model.code} · ${model.description}</p>
          </div>
          <div class="manager-model-stat">
            <strong>${targeted} 专属片段</strong>
            ${stats.applicable} 可见
          </div>
          <button
            class="remove-model"
            title="移除 ${model.name}"
            @click=${() => this.emit('remove-model', model.id)}
          >
            ${icon('trash', 14)}
          </button>
        </div>
      `;
    });
  }

  render() {
    if (!this.open) return null;
    const unreachable = getUnreachable(this.state);
    return html`
      <div
        class="modal-backdrop"
        @mousedown=${(event: MouseEvent) => {
          if (event.target === event.currentTarget) this.close();
        }}
      >
        <section
          class="modal manager"
          role="dialog"
          aria-modal="true"
          aria-label="型号管理"
        >
          <header class="modal-head">
            <span class="modal-icon" style="color:#496c5b;background:#e7eee9"
              >${icon('model', 17)}</span
            >
            <div class="modal-title-wrap">
              <h2 class="modal-title">型号与分支</h2>
              <p class="modal-subtitle">
                基础章节对所有型号复用；条件片段仅在指定型号展开时出现。
              </p>
            </div>
            <button class="modal-close" aria-label="关闭" @click=${this.close}>
              ${icon('close', 16)}
            </button>
          </header>
          <div class="modal-body">
            <div class="manager-list">${this.renderModelRows()}</div>
            ${!this.state.models.length
              ? html`<div class="preview-empty" style="margin:4px auto">
                  暂无型号。添加型号后可重新预览基础分支。
                </div>`
              : ''}
            ${unreachable.length
              ? html`
                  <div class="manager-warning">
                    ${icon('warning', 14)}
                    <span
                      >当前有 ${unreachable.length}
                      个条件片段不可达。相关目标型号已被移除，请在章节编辑器中重新指定型号或恢复型号。</span
                    >
                  </div>
                `
              : ''}
            <div class="manager-add">
              <div class="manager-add-title">${icon('plus', 12)} 添加型号分支</div>
              <div class="inline-fields">
                <input
                  class="text-input"
                  .value=${this.name}
                  placeholder="型号名称，如 AeroSense X5"
                  @input=${(event: Event) => {
                    this.name = (event.target as HTMLInputElement).value;
                  }}
                />
                <input
                  class="text-input"
                  .value=${this.shortName}
                  placeholder="简称，如 X5"
                  @input=${(event: Event) => {
                    this.shortName = (event.target as HTMLInputElement).value;
                  }}
                />
                <input
                  class="text-input"
                  .value=${this.code}
                  placeholder="代码 AS-X5"
                  @input=${(event: Event) => {
                    this.code = (event.target as HTMLInputElement).value;
                  }}
                />
              </div>
              <div class="manager-add-footer">
                <span class="form-hint" style="margin-left:0"
                  >新分支会自动继承全部基础章节</span
                >
                <button class="btn small primary" @click=${this.addModel}>
                  ${icon('plus', 11)} 添加
                </button>
              </div>
              ${this.error
                ? html`<div class="modal-error" style="margin-top:7px">
                    ${this.error}
                  </div>`
                : ''}
            </div>
          </div>
          <footer class="modal-footer">
            <span class="form-note" style="margin:0;padding:0;background:none">
              ${icon('lock', 11)} 所有变更仅保存在此浏览器
            </span>
            <span class="modal-footer-spacer"></span>
            <button class="btn" @click=${this.close}>完成</button>
          </footer>
        </section>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'model-manager': ModelManager;
  }
}
