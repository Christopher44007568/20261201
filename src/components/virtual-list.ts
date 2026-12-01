import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';

export interface VirtualRow {
  id: string;
}

/**
 * 固定行高虚拟列表：无论多少行，DOM 中只保留可视区 + 缓冲行。
 * 行内容由父组件通过 renderRow 回调渲染，保持组件与业务解耦。
 */
@customElement('virtual-list')
export class VirtualList<T extends VirtualRow> extends LitElement {
  static override styles = css`
    :host {
      display: block;
      position: relative;
      overflow: auto;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--panel);
    }
    .spacer {
      position: relative;
      width: 100%;
    }
    .window {
      position: absolute;
      left: 0;
      right: 0;
    }
    .row {
      height: var(--row-height, 36px);
      display: flex;
      align-items: center;
      padding: 0 12px;
      border-bottom: 1px solid var(--border);
      font-size: 13px;
      gap: 8px;
      white-space: nowrap;
      overflow: hidden;
    }
  `;

  @property({ attribute: false })
  items: T[] = [];

  @property({ attribute: false })
  renderRow: (item: T, index: number) => unknown = () => null;

  @property({ type: Number })
  rowHeight = 36;

  @property({ type: Number })
  viewportHeight = 420;

  @property({ type: Number })
  private scrollOffset = 0;

  private onScroll = (event: Event): void => {
    this.scrollOffset = (event.target as HTMLElement).scrollTop;
  };

  override render() {
    const totalHeight = this.items.length * this.rowHeight;
    const overscan = 6;
    const firstIndex = Math.max(0, Math.floor(this.scrollOffset / this.rowHeight) - overscan);
    const visibleCount = Math.ceil(this.viewportHeight / this.rowHeight) + overscan * 2;
    const lastIndex = Math.min(this.items.length, firstIndex + visibleCount);
    const visibleItems = this.items.slice(firstIndex, lastIndex);

    return html`
      <div class="spacer" style="height: ${totalHeight}px">
        <div class="window" style="top: ${firstIndex * this.rowHeight}px">
          ${visibleItems.map(
            (item, offset) => html`
              <div class="row" style="height: ${this.rowHeight}px">
                ${this.renderRow(item, firstIndex + offset)}
              </div>
            `,
          )}
        </div>
      </div>
    `;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener('scroll', this.onScroll, { passive: true });
    this.style.height = `${this.viewportHeight}px`;
  }

  override disconnectedCallback(): void {
    this.removeEventListener('scroll', this.onScroll);
    super.disconnectedCallback();
  }

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has('viewportHeight')) {
      this.style.height = `${this.viewportHeight}px`;
    }
  }
}
