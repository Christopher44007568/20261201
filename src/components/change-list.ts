import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { ChangeItem } from '../data/types.js';

const KIND_LABEL: Record<ChangeItem['kind'], string> = {
  added: '新增',
  removed: '删除',
  modified: '修改'
};

/** 变更清单：展示每条变更及其页码，高风险项需逐项勾选确认 */
@customElement('change-list')
export class ChangeList extends LitElement {
  @property({ attribute: false }) changes: ChangeItem[] = [];
  @property({ attribute: false }) confirmed: ReadonlySet<string> = new Set();
  @property({ attribute: false }) pageOfBlock: ReadonlyMap<string, number> = new Map();

  static styles = css`
    :host {
      display: block;
    }
    h3 {
      margin: 0 0 8px;
      font-size: 13px;
      color: #666;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .item {
      border: 1px solid #e2e4ea;
      border-radius: 8px;
      padding: 10px 12px;
      margin-bottom: 8px;
      background: #fff;
    }
    .item.high {
      border-color: #f3c2cf;
      background: #fff5f7;
    }
    .row {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .badge {
      font-size: 11px;
      padding: 1px 6px;
      border-radius: 999px;
      background: #e7f0ff;
      color: #3b5bdb;
      white-space: nowrap;
    }
    .badge.high {
      background: #ffe3e9;
      color: #c2255c;
    }
    .summary {
      flex: 1;
      font-size: 13px;
      color: #2b2b3a;
    }
    .page-link {
      font-size: 12px;
      color: #3b5bdb;
      background: none;
      border: none;
      cursor: pointer;
      padding: 2px 4px;
      white-space: nowrap;
    }
    .page-link:hover {
      text-decoration: underline;
    }
    details {
      margin-top: 6px;
      font-size: 12px;
      color: #666;
      white-space: pre-wrap;
    }
    label.confirm {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 8px;
      font-size: 12px;
      color: #c2255c;
      cursor: pointer;
    }
  `;

  private pageOf(change: ChangeItem): number | undefined {
    return change.anchorBlockId ? this.pageOfBlock.get(change.anchorBlockId) : undefined;
  }

  private jump(change: ChangeItem) {
    if (!change.anchorBlockId) return;
    this.dispatchEvent(
      new CustomEvent('jump-to-block', {
        detail: { blockId: change.anchorBlockId },
        bubbles: true,
        composed: true
      })
    );
  }

  private toggle(change: ChangeItem, e: Event) {
    const checked = (e.target as HTMLInputElement).checked;
    this.dispatchEvent(
      new CustomEvent('toggle-confirm', {
        detail: { changeId: change.id, confirmed: checked },
        bubbles: true,
        composed: true
      })
    );
  }

  render() {
    return html`
      <h3>变更清单（相对上一版本，共 ${this.changes.length} 项）</h3>
      ${this.changes.map((c) => {
        const page = this.pageOf(c);
        return html`
          <div class="item ${c.risk === 'high' ? 'high' : ''}">
            <div class="row">
              <span class="badge ${c.risk === 'high' ? 'high' : ''}"
                >${c.risk === 'high' ? '高风险' : '常规'}</span
              >
              <span class="badge">${KIND_LABEL[c.kind]}</span>
              <span class="summary">[${c.sectionTitle}] ${c.summary}</span>
              ${page !== undefined
                ? html`<button
                    class="page-link"
                    title="定位到预览"
                    @click=${() => this.jump(c)}
                    >第 ${page} 页</button
                  >`
                : ''}
            </div>
            <details>
              <summary>详情</summary>
              ${c.detail}
            </details>
            ${c.risk === 'high'
              ? html`<label class="confirm">
                  <input
                    type="checkbox"
                    .checked=${this.confirmed.has(c.id)}
                    @change=${(e: Event) => this.toggle(c, e)}
                  />
                  我已审阅并确认此高风险变更
                </label>`
              : ''}
          </div>
        `;
      })}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'change-list': ChangeList;
  }
}
