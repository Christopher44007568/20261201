import { LitElement, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { icon } from '../icons';
import type {
  ContentBlock,
  ExpandedChapter,
  ManualModel,
  ManualState,
  ViewMode,
} from '../types';
import {
  expandForModel,
  getConditionStats,
  getUnreachable,
  isCondition,
  padNumber,
} from '../utils';

@customElement('preview-panel')
export class PreviewPanel extends LitElement {
  @property({ attribute: false }) state!: ManualState;
  @property() modelId = '';
  @property() mode: ViewMode = 'preview';
  @property() compareLeft = '';
  @property() compareRight = '';

  protected createRenderRoot() {
    return this;
  }

  private emit(name: string, detail?: unknown) {
    this.dispatchEvent(
      new CustomEvent(name, { detail, bubbles: true, composed: true }),
    );
  }

  private model(id: string): ManualModel | undefined {
    return this.state.models.find((candidate) => candidate.id === id);
  }

  private renderTop() {
    const active = this.model(this.modelId);
    return html`
      <div class="preview-topline">
        <div class="preview-topbar">
          <div class="preview-title-wrap">
            ${icon(this.mode === 'preview' ? 'eye' : 'compare', 13)}
            <h2 class="preview-title">
              ${this.mode === 'preview' ? '展开预览' : '型号差异比较'}
            </h2>
            <span class="live-badge">LIVE</span>
          </div>
          <div class="preview-actions">
            <div class="view-switch">
              <button
                class=${this.mode === 'preview' ? 'active' : ''}
                @click=${() => this.emit('change-mode', 'preview')}
              >
                ${icon('eye', 11)} 预览
              </button>
              <button
                class=${this.mode === 'compare' ? 'active' : ''}
                @click=${() => this.emit('change-mode', 'compare')}
              >
                ${icon('compare', 11)} 比较
              </button>
            </div>
            <button
              class="icon-mini"
              title="导出当前展开结果"
              @click=${() => this.emit('export-manual')}
            >
              ${icon('download', 13)}
            </button>
          </div>
        </div>
        ${this.mode === 'preview'
          ? html`
              <div class="model-tabs">
                ${this.state.models.map((model) => {
                  const stats = getConditionStats(this.state, model.id);
                  return html`
                    <button
                      class="model-tab ${model.id === this.modelId ? 'active' : ''}"
                      style="--model-color:${model.color}"
                      @click=${() => this.emit('change-model', model.id)}
                    >
                      <span class="tab-dot"></span>
                      ${model.shortName}
                      <span class="tab-count">${stats.applicable}</span>
                    </button>
                  `;
                })}
                ${active
                  ? html`<span
                      style="margin-left:auto;color:#a0a39b;font-family:var(--mono);font-size:7px"
                      >${active.revision} / ${active.code}</span
                    >`
                  : ''}
              </div>
            `
          : ''}
      </div>
    `;
  }

  private renderToc(chapters: ExpandedChapter[]) {
    return html`
      <div class="toc">
        <div class="toc-heading">CONTENTS · 编号连续且唯一</div>
        ${chapters.map(
          (chapter) => html`
            <div class="toc-row">
              <span>${chapter.number}</span>
              <span>${chapter.chapter.title}</span>
              <em>${chapter.hasConditions ? 'COND' : `${chapter.blocks.length} BLOCKS`}</em>
            </div>
          `,
        )}
      </div>
    `;
  }

  private renderBlock(block: ContentBlock, model: ManualModel) {
    if (isCondition(block)) {
      return html`
        <div class="preview-block preview-condition">
          <div class="condition-tag">CONDITIONAL · ${model.shortName} ONLY</div>
          <h4>${block.title}</h4>
          <p>${block.body}</p>
        </div>
      `;
    }
    if (block.type === 'paragraph') {
      return html`<div class="preview-block">
        <p class="preview-paragraph">${block.body}</p>
      </div>`;
    }
    if (block.type === 'callout') {
      return html`
        <div class="preview-block preview-callout ${block.tone ?? 'note'}">
          <span class="preview-callout-icon">${icon('callout', 12)}</span>
          <div>
            <strong>${block.title ?? ''}</strong>
            <p>${block.body}</p>
          </div>
        </div>
      `;
    }
    return html`
      <div class="preview-block">
        <h4 class="preview-steps-title">${block.title ?? ''}</h4>
        <p class="preview-steps-intro">${block.body}</p>
        <ol class="preview-steps">
          ${(block.items ?? []).map((item) => html`<li>${item}</li>`)}
        </ol>
      </div>
    `;
  }

  private renderPreview() {
    const model = this.model(this.modelId) ?? this.state.models[0];
    if (!model) {
      return html`
        <div class="preview-scroll">
          <div class="preview-empty">
            <div class="preview-empty-icon">${icon('model', 22)}</div>
            <h3>没有可预览的型号</h3>
            <p>请在型号管理中添加一个型号。基础章节会自动复用到新的分支。</p>
            <button class="btn primary small" @click=${() => this.emit('manage-models')}>
              ${icon('plus', 12)} 添加型号
            </button>
          </div>
        </div>
      `;
    }
    const chapters = expandForModel(this.state.chapters, model.id, this.state.models);
    return html`
      <div class="preview-scroll">
        <article
          class="manual-page"
          style="--model-color:${model.color};--model-tint:${model.tint}"
        >
          <header class="manual-cover">
            <div class="cover-top">
              <span class="cover-brandmark">${icon('branch', 13)}</span>
              <span class="cover-brand">AEROSENSE / FIELD SYSTEMS</span>
              <span class="cover-revision">REV ${this.state.meta.revision}</span>
            </div>
            <div class="cover-kicker">PRODUCT MANUAL · USER EDITION</div>
            <h3 class="cover-title">${this.state.meta.title}</h3>
            <div class="cover-footer">
              <div class="cover-meta-item">
                适用型号<strong>${model.name}</strong>
              </div>
              <div class="cover-meta-item">
                文档版本<strong>${this.state.meta.version} / ${model.revision}</strong>
              </div>
              <div class="cover-meta-item">
                条件片段<strong>${getConditionStats(this.state, model.id).applicable} 处</strong>
              </div>
              <span class="cover-stamp">${model.code}</span>
            </div>
          </header>
          <div class="manual-content">
            ${this.renderToc(chapters)}
            ${chapters.map(
              (chapter) => html`
                <section class="preview-chapter">
                  <div class="preview-chapter-head">
                    <span class="preview-chapter-number">${chapter.number}</span>
                    <h3 class="preview-chapter-title">${chapter.chapter.title}</h3>
                  </div>
                  <p class="preview-chapter-summary">${chapter.chapter.summary}</p>
                  ${chapter.blocks.map((block) => this.renderBlock(block, model))}
                </section>
              `,
            )}
            <footer class="page-footer">
              <span>${this.state.meta.title} · ${model.name}</span>
              <span>${padNumber(this.state.chapters.length)} SECTIONS</span>
              <span>${model.code}</span>
            </footer>
          </div>
        </article>
      </div>
    `;
  }

  private conditionLabel(block: ContentBlock, models: ManualModel[]) {
    if (!isCondition(block)) return '';
    return block.models
      .map((id) => models.find((model) => model.id === id)?.shortName ?? '已移除')
      .join(' + ');
  }

  private renderCompareColumn(
    model: ManualModel | undefined,
    chapters: ExpandedChapter[],
    side: 'left' | 'right',
  ) {
    if (!model) {
      return html`<div class="compare-column">
        <div class="compare-empty">请选择一个型号</div>
      </div>`;
    }
    const otherId = side === 'left' ? this.compareRight : this.compareLeft;
    return html`
      <div
        class="compare-column"
        style="--model-color:${model.color};--model-tint:${model.tint}"
      >
        <header class="compare-column-head">
          <span class="model-mark">${model.shortName.slice(0, 3).toUpperCase()}</span>
          <span class="compare-column-title">
            <strong>${model.name}</strong>
            <span>${model.code} · ${getConditionStats(this.state, model.id).applicable} 条件</span>
          </span>
          <span class="compare-revision">${model.revision}</span>
        </header>
        <div class="compare-content">
          ${chapters.map(
            (chapter) => html`
              <section class="compare-chapter">
                <div class="compare-chapter-head">
                  <span>${chapter.number}</span>
                  <h4>${chapter.chapter.title}</h4>
                </div>
                ${chapter.blocks.map((block) => {
                  const conditional = isCondition(block);
                  const onlyHere =
                    conditional &&
                    block.models.includes(model.id) &&
                    !block.models.includes(otherId);
                  const shared =
                    conditional &&
                    block.models.includes(model.id) &&
                    block.models.includes(otherId);
                  return html`
                    <div
                      class="compare-block ${onlyHere
                        ? side === 'left'
                          ? 'only-a is-different'
                          : 'is-different'
                        : ''} ${shared ? 'shared-condition' : ''}"
                    >
                      ${conditional
                        ? html`<span class="compare-block-label"
                            >${onlyHere ? '仅此分支' : '条件'} ·
                            ${this.conditionLabel(block, this.state.models)}</span
                          >`
                        : ''}
                      <strong>
                        ${block.type === 'condition' || block.type === 'callout'
                          ? (block as { title?: string }).title ?? '提示'
                          : block.type === 'steps'
                            ? (block as { title?: string }).title ?? '操作步骤'
                            : ''}
                      </strong>
                      <p>${block.body}</p>
                    </div>
                  `;
                })}
              </section>
            `,
          )}
        </div>
      </div>
    `;
  }

  private renderCompare() {
    const leftModel = this.model(this.compareLeft);
    const rightModel = this.model(this.compareRight);
    const left = expandForModel(
      this.state.chapters,
      this.compareLeft,
      this.state.models,
    );
    const right = expandForModel(
      this.state.chapters,
      this.compareRight,
      this.state.models,
    );
    let onlyLeft = 0;
    let onlyRight = 0;
    let shared = 0;
    this.state.chapters.forEach((chapter) =>
      chapter.blocks.forEach((block) => {
        if (!isCondition(block)) return;
        const inLeft = block.models.includes(this.compareLeft);
        const inRight = block.models.includes(this.compareRight);
        if (inLeft && inRight) shared += 1;
        else if (inLeft) onlyLeft += 1;
        else if (inRight) onlyRight += 1;
      }),
    );
    return html`
      <div class="compare-scroll">
        <div class="compare-toolbar">
          <select
            class="compare-model-select"
            .value=${this.compareLeft}
            @change=${(event: Event) =>
              this.emit('change-compare', {
                side: 'left',
                id: (event.target as HTMLSelectElement).value,
              })}
          >
            ${this.state.models.map(
              (model) => html`<option value=${model.id}>${model.name}</option>`,
            )}
          </select>
          <span class="compare-versus">VS</span>
          <select
            class="compare-model-select"
            .value=${this.compareRight}
            @change=${(event: Event) =>
              this.emit('change-compare', {
                side: 'right',
                id: (event.target as HTMLSelectElement).value,
              })}
          >
            ${this.state.models.map(
              (model) => html`<option value=${model.id}>${model.name}</option>`,
            )}
          </select>
        </div>
        <div class="diff-summary">
          <span class="diff-summary-item added">仅左 ${onlyLeft}</span>
          <span class="diff-summary-item removed">仅右 ${onlyRight}</span>
          <span class="diff-summary-item">共同条件 ${shared}</span>
          <span class="diff-summary-note">差异区块已高亮</span>
        </div>
        <div class="compare-grid">
          ${this.renderCompareColumn(leftModel, left, 'left')}
          ${this.renderCompareColumn(rightModel, right, 'right')}
        </div>
      </div>
    `;
  }

  render() {
    const unreachable = getUnreachable(this.state);
    return html`
      <aside class="preview-pane">
        ${this.renderTop()}
        ${unreachable.length
          ? html`
              <div class="unreachable-banner">
                ${icon('warning', 13)}
                <span
                  ><strong>${unreachable.length} 个条件片段不可达。</strong>
                  目标型号已移除，预览中已排除这些片段。</span
                >
                <button @click=${() => this.emit('open-issues')}>查看位置</button>
              </div>
            `
          : ''}
        ${this.mode === 'preview' ? this.renderPreview() : this.renderCompare()}
      </aside>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'preview-panel': PreviewPanel;
  }
}
