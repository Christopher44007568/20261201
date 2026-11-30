import { LitElement, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { icon } from '../icons';
import type {
  Chapter,
  ConditionalBlock,
  ContentBlock,
  ManualModel,
} from '../types';
import {
  conditionMissingIds,
  isCondition,
  isConditionUnreachable,
  padNumber,
} from '../utils';

@customElement('chapter-canvas')
export class ChapterCanvas extends LitElement {
  @property({ attribute: false }) chapter?: Chapter;
  @property({ type: Number }) chapterIndex = 0;
  @property({ attribute: false }) models: ManualModel[] = [];
  @property() selectedBlockId = '';

  protected createRenderRoot() {
    return this;
  }

  private emit(name: string, detail?: unknown) {
    this.dispatchEvent(
      new CustomEvent(name, { detail, bubbles: true, composed: true }),
    );
  }

  private value(event: Event) {
    return (event.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  private patchBlock(id: string, patch: Partial<ContentBlock>) {
    this.emit('update-block', { blockId: id, patch });
  }

  private renderActions(block: ContentBlock) {
    return html`
      <span class="block-actions">
        ${isCondition(block)
          ? html`
              <button
                class="block-action"
                title="编辑条件规则"
                @click=${(event: Event) => {
                  event.stopPropagation();
                  this.emit('edit-condition', block.id);
                }}
              >
                ${icon('settings', 13)}
              </button>
            `
          : ''}
        <button
          class="block-action danger"
          title="删除区块"
          @click=${(event: Event) => {
            event.stopPropagation();
            this.emit('delete-block', block.id);
          }}
        >
          ${icon('trash', 13)}
        </button>
      </span>
    `;
  }

  private renderCondition(block: ConditionalBlock) {
    const missing = conditionMissingIds(block, this.models);
    const unreachable = isConditionUnreachable(block, this.models);
    const targets = block.models.map((id) => {
      const model = this.models.find((candidate) => candidate.id === id);
      return {
        id,
        name: model?.shortName ?? `已移除 · ${id}`,
        color: model?.color ?? '#9d625f',
        tint: model?.tint ?? '#f3e4e2',
        missing: !model,
      };
    });
    return html`
      <div
        class="block-wrap condition-card ${block.id === this.selectedBlockId
          ? 'selected'
          : ''}"
        @click=${() => this.emit('select-block', block.id)}
      >
        <div class="block-inner">
          <div class="block-gutter">
            <span class="drag-handle">${icon('drag', 15)}</span>
            <span class="block-type-icon condition-icon">${icon('condition', 15)}</span>
          </div>
          <div class="block-main">
            <div class="block-topline">
              <span class="condition-label">条件片段</span>
              <span class="target-chips">
                ${targets.map(
                  (target) => html`
                    <span
                      class="target-chip ${target.missing ? 'missing' : ''}"
                      style="--model-color:${target.color};--model-tint:${target.tint}"
                      >${target.name}</span
                    >
                  `,
                )}
              </span>
              ${this.renderActions(block)}
            </div>
            <input
              class="block-title-input"
              .value=${block.title}
              aria-label="条件片段标题"
              @focusin=${() => this.emit('select-block', block.id)}
              @input=${(event: Event) =>
                this.patchBlock(block.id, { title: this.value(event) })}
            />
            <textarea
              class="block-body-input"
              rows="3"
              .value=${block.body}
              aria-label="条件片段内容"
              @focusin=${() => this.emit('select-block', block.id)}
              @input=${(event: Event) =>
                this.patchBlock(block.id, { body: this.value(event) })}
            ></textarea>
            ${unreachable
              ? html`
                  <div class="condition-unreachable">
                    ${icon('warning', 13)} 不可达：所有目标型号均已移除。此片段不会在任何展开结果中出现。
                  </div>
                `
              : missing.length
                ? html`
                    <div class="condition-missing">
                      ${missing.length} 个目标型号已移除，片段仍对其他目标型号可达。
                    </div>
                  `
                : ''}
            <div class="condition-footer">
              <span class="condition-rule">
                ${unreachable
                  ? 'NO TARGET · 需要重新指定型号'
                  : `WHEN · ${targets.map((target) => target.name).join(' OR ')}`}
              </span>
              <button
                class="condition-edit"
                @click=${(event: Event) => {
                  event.stopPropagation();
                  this.emit('edit-condition', block.id);
                }}
              >
                编辑目标型号
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  private renderSteps(block: ContentBlock) {
    if (block.type !== 'steps') return '';
    const items = block.items ?? [];
    return html`
      <input
        class="block-title-input"
        .value=${block.title ?? ''}
        placeholder="步骤标题"
        @focusin=${() => this.emit('select-block', block.id)}
        @input=${(event: Event) =>
          this.patchBlock(block.id, { title: this.value(event) })}
      />
      <textarea
        class="block-body-input"
        rows="2"
        .value=${block.body}
        placeholder="步骤说明"
        @focusin=${() => this.emit('select-block', block.id)}
        @input=${(event: Event) =>
          this.patchBlock(block.id, { body: this.value(event) })}
      ></textarea>
      <div class="steps-editor">
        ${items.map(
          (item, index) => html`
            <div class="step-edit-row">
              <span class="step-edit-index">${index + 1}</span>
              <input
                class="step-input"
                .value=${item}
                aria-label="步骤 ${index + 1}"
                @input=${(event: Event) => {
                  const next = [...items];
                  next[index] = this.value(event);
                  this.patchBlock(block.id, { items: next });
                }}
              />
              <button
                class="step-remove"
                title="删除步骤"
                @click=${() =>
                  this.patchBlock(block.id, {
                    items: items.filter((_, itemIndex) => itemIndex !== index),
                  })}
              >
                ${icon('close', 11)}
              </button>
            </div>
          `,
        )}
        <button
          class="add-step"
          @click=${() =>
            this.patchBlock(block.id, {
              items: [...items, '新的操作步骤'],
            })}
        >
          + 添加步骤
        </button>
      </div>
    `;
  }

  private renderBlock(block: ContentBlock) {
    if (isCondition(block)) return this.renderCondition(block);
    const typeLabel =
      block.type === 'paragraph'
        ? '正文段落'
        : block.type === 'steps'
          ? '操作步骤'
          : '提示框';
    return html`
      <div
        class="block-wrap ${block.id === this.selectedBlockId ? 'selected' : ''}"
        @click=${() => this.emit('select-block', block.id)}
      >
        <div class="block-inner">
          <div class="block-gutter">
            <span class="drag-handle">${icon('drag', 15)}</span>
            <span class="block-type-icon">${icon(block.type, 15)}</span>
          </div>
          <div class="block-main">
            <div class="block-topline">
              <span class="block-label">${typeLabel}</span>
              ${block.type === 'callout'
                ? html`
                    <select
                      class="tone-select"
                      .value=${block.tone ?? 'note'}
                      aria-label="提示样式"
                      @click=${(event: Event) => event.stopPropagation()}
                      @change=${(event: Event) =>
                        this.patchBlock(block.id, {
                          tone: (event.target as HTMLSelectElement)
                            .value as 'note' | 'tip' | 'warning',
                        })}
                    >
                      <option value="note">说明</option>
                      <option value="tip">建议</option>
                      <option value="warning">注意</option>
                    </select>
                  `
                : ''}
              ${this.renderActions(block)}
            </div>
            ${block.type === 'paragraph'
              ? html`
                  <textarea
                    class="block-body-input"
                    rows="3"
                    .value=${block.body}
                    aria-label="段落内容"
                    @focusin=${() => this.emit('select-block', block.id)}
                    @input=${(event: Event) =>
                      this.patchBlock(block.id, { body: this.value(event) })}
                  ></textarea>
                `
              : ''}
            ${block.type === 'steps' ? this.renderSteps(block) : ''}
            ${block.type === 'callout'
              ? html`
                  <div class="callout-editor ${block.tone ?? 'note'}">
                    <input
                      class="block-title-input"
                      .value=${block.title ?? ''}
                      placeholder="提示标题"
                      @focusin=${() => this.emit('select-block', block.id)}
                      @input=${(event: Event) =>
                        this.patchBlock(block.id, {
                          title: this.value(event),
                        })}
                    />
                    <textarea
                      class="block-body-input"
                      rows="2"
                      .value=${block.body}
                      placeholder="提示内容"
                      @focusin=${() => this.emit('select-block', block.id)}
                      @input=${(event: Event) =>
                        this.patchBlock(block.id, { body: this.value(event) })}
                    ></textarea>
                  </div>
                `
              : ''}
          </div>
        </div>
      </div>
    `;
  }

  render() {
    if (!this.chapter) {
      return html`<section class="editor-pane"><div class="empty-chapter">请选择一个章节</div></section>`;
    }
    const conditionCount = this.chapter.blocks.filter(isCondition).length;
    return html`
      <section class="editor-pane">
        <div class="pane-toolbar">
          <span class="pane-title">${icon('layers', 13)} 结构编辑</span>
          <span class="pane-toolbar-spacer"></span>
          <span class="mini-status">实时同步至预览</span>
        </div>
        <div class="editor-scroll">
          <div class="chapter-head">
            <div class="chapter-kicker">
              <span class="chapter-index">CHAPTER ${padNumber(this.chapterIndex + 1)}</span>
              <span class="chapter-kind">基础章节 · 全型号复用</span>
            </div>
            <input
              class="chapter-title-input"
              .value=${this.chapter.title}
              aria-label="章节标题"
              @input=${(event: Event) =>
                this.emit('update-chapter', { title: this.value(event) })}
            />
            <textarea
              class="chapter-summary-input"
              rows="2"
              .value=${this.chapter.summary}
              aria-label="章节摘要"
              @input=${(event: Event) =>
                this.emit('update-chapter', { summary: this.value(event) })}
            ></textarea>
            <div class="chapter-meta-row">
              <span>${this.chapter.blocks.length} BLOCKS</span>
              <span class="sep">/</span>
              <span>${conditionCount} CONDITIONAL</span>
              <span class="sep">/</span>
              <span>${this.models.length} VARIANTS</span>
            </div>
          </div>

          <div class="blocks-list">
            ${this.chapter.blocks.length
              ? repeat(
                  this.chapter.blocks,
                  (block) => block.id,
                  (block) => this.renderBlock(block),
                )
              : html`<div class="empty-chapter">
                  本章节还没有内容，从下方添加一个区块。
                </div>`}
          </div>

          <div class="insert-zone">
            <div class="insert-zone-label">插入内容区块</div>
            <div class="insert-actions">
              <button
                class="insert-btn"
                @click=${() => this.emit('add-block', 'paragraph')}
              >
                ${icon('paragraph', 14)} 段落
              </button>
              <button
                class="insert-btn"
                @click=${() => this.emit('add-block', 'steps')}
              >
                ${icon('steps', 14)} 步骤
              </button>
              <button
                class="insert-btn"
                @click=${() => this.emit('add-block', 'callout')}
              >
                ${icon('callout', 14)} 提示
              </button>
              <button
                class="insert-btn condition"
                @click=${() => this.emit('add-condition')}
              >
                ${icon('condition', 14)} 条件片段
              </button>
            </div>
          </div>
          <div class="editor-footer-note">
            ${this.chapter.id.toUpperCase()} · 基础内容将在所有型号分支中复用
          </div>
        </div>
      </section>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'chapter-canvas': ChapterCanvas;
  }
}
