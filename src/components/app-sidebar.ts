import { LitElement, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { icon } from '../icons';
import type { ManualState } from '../types';
import {
  chapterConditionSummary,
  getConditionStats,
  getUnreachable,
  padNumber,
  validateNumbering,
} from '../utils';

@customElement('app-sidebar')
export class AppSidebar extends LitElement {
  @property({ attribute: false }) state!: ManualState;
  @property() activeChapterId = '';
  @property() activeModelId = '';

  protected createRenderRoot() {
    return this;
  }

  private emit(name: string, detail?: unknown) {
    this.dispatchEvent(
      new CustomEvent(name, { detail, bubbles: true, composed: true }),
    );
  }

  private renderModels() {
    return this.state.models.map((model) => {
      const stats = getConditionStats(this.state, model.id);
      return html`
        <button
          class="model-row ${model.id === this.activeModelId ? 'active' : ''}"
          style="--model-color:${model.color};--model-tint:${model.tint}"
          @click=${() => this.emit('select-model', model.id)}
        >
          <span class="model-mark">${model.shortName.slice(0, 3).toUpperCase()}</span>
          <span class="model-copy">
            <span class="model-name">${model.name}</span>
            <span class="model-meta">
              ${model.code}
              <span class="mini-dot"></span>
              ${stats.applicable} 条件
            </span>
          </span>
          <span class="model-row-arrow">${icon('chevronRight', 13)}</span>
        </button>
      `;
    });
  }

  private renderOutline() {
    return this.state.chapters.map((chapter, index) => {
      const summary = chapterConditionSummary(chapter, this.state.models);
      return html`
        <button
          class="outline-row ${chapter.id === this.activeChapterId ? 'active' : ''}"
          @click=${() => this.emit('select-chapter', chapter.id)}
        >
          <span class="outline-number">${padNumber(index + 1)}</span>
          <span class="outline-title">${chapter.title}</span>
          <span class="outline-badges">
            ${summary.total
              ? html`<span class="tiny-badge">${icon('condition', 9)} ${summary.total}</span>`
              : ''}
            ${summary.unreachable
              ? html`<span class="tiny-badge danger">${icon('warning', 9)}</span>`
              : ''}
          </span>
        </button>
      `;
    });
  }

  private renderHealth() {
    const unreachable = getUnreachable(this.state);
    const numberingOk = validateNumbering(this.state);
    if (unreachable.length) {
      return html`
        <button class="health-card warning" @click=${() => this.emit('open-issues')}>
          <span class="health-icon">${icon('warning', 12, 2)}</span>
          <span class="health-copy">
            <span class="health-title">${unreachable.length} 个条件片段不可达</span>
            <span class="health-note"
              >目标型号已移除，展开预览时不会出现这些内容。点击定位。</span
            >
          </span>
        </button>
      `;
    }
    return html`
      <div class="health-card">
        <span class="health-icon">${icon('check', 11, 2.2)}</span>
        <span class="health-copy">
          <span class="health-title">分支检查通过</span>
          <span class="health-note"
            >章节编号唯一 · ${this.state.models.length} 个型号可正常展开</span
          >
        </span>
      </div>
      ${!numberingOk
        ? html`<div class="health-note" style="color:#a34d37;padding:6px">
            检测到重复章节编号
          </div>`
        : ''}
    `;
  }

  render() {
    return html`
      <aside class="sidebar">
        <div class="sidebar-scroll">
          <section class="sidebar-section">
            <div class="sidebar-heading">
              <span>型号版本</span>
              <span class="count">${this.state.models.length}</span>
              <button
                class="icon-mini"
                title="管理型号"
                @click=${() => this.emit('manage-models')}
              >
                ${icon('settings', 13)}
              </button>
            </div>
            <div class="model-list">${this.renderModels()}</div>
          </section>

          <section class="sidebar-section">
            <div class="sidebar-heading">
              <span>文档结构</span>
              <span class="count">${this.state.chapters.length}</span>
              <button
                class="icon-mini"
                title="新增章节"
                @click=${() => this.emit('add-chapter')}
              >
                ${icon('plus', 13)}
              </button>
            </div>
            <div class="outline-list">${this.renderOutline()}</div>
          </section>
        </div>

        <div class="sidebar-footer">
          ${this.renderHealth()}
          <div class="sidebar-utility">
            <button @click=${() => this.emit('manage-models')}>
              ${icon('model', 12)} 型号管理
            </button>
            <button @click=${() => this.emit('show-local-info')}>
              ${icon('lock', 11)} 本机数据
            </button>
          </div>
        </div>
      </aside>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'app-sidebar': AppSidebar;
  }
}
