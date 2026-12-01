import { LitElement, css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { docV1 } from '../data/v1.js';
import { docV2 } from '../data/v2.js';
import { diffVersions } from '../lib/diff.js';
import { paginate } from '../lib/paginate.js';
import { canPublish, unconfirmedHighRisk } from '../lib/publishGate.js';
import './doc-toc.js';
import './doc-page.js';
import './change-list.js';

@customElement('doc-previewer')
export class DocPreviewer extends LitElement {
  @state() private confirmed = new Set<string>();
  @state() private published = false;
  @state() private highlightBlockId = '';

  private readonly doc = docV2;
  private readonly changes = diffVersions(docV1, docV2);
  private readonly pagination = paginate(docV2);

  static styles = css`
    :host {
      display: block;
      font-family: 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif;
      background: #f4f5f9;
      min-height: 100vh;
    }
    header {
      padding: 14px 24px;
      background: #1a1a2e;
      color: #fff;
      display: flex;
      align-items: baseline;
      gap: 12px;
    }
    header h1 {
      font-size: 17px;
      margin: 0;
    }
    header .ver {
      font-size: 12px;
      color: #9aa0c3;
    }
    .layout {
      display: grid;
      grid-template-columns: 220px 1fr 360px;
      gap: 20px;
      padding: 20px 24px;
      align-items: start;
    }
    aside,
    .panel {
      position: sticky;
      top: 20px;
      max-height: calc(100vh - 40px);
      overflow: auto;
      background: #fff;
      border: 1px solid #e2e4ea;
      border-radius: 8px;
      padding: 14px;
    }
    .links h3 {
      margin: 16px 0 6px;
      font-size: 13px;
      color: #666;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .links a {
      display: block;
      font-size: 13px;
      color: #3b5bdb;
      padding: 3px 0;
      word-break: break-all;
    }
    .publish-bar {
      margin-top: 12px;
      padding-top: 12px;
      border-top: 1px solid #eee;
    }
    .publish-bar button {
      width: 100%;
      padding: 10px;
      font-size: 14px;
      border: none;
      border-radius: 8px;
      cursor: pointer;
      background: #3b5bdb;
      color: #fff;
    }
    .publish-bar button:disabled {
      background: #c3c8d8;
      cursor: not-allowed;
    }
    .status {
      margin-top: 8px;
      font-size: 12px;
      color: #666;
    }
    .status.ok {
      color: #2b8a3e;
      font-weight: 600;
    }
    .status.blocked {
      color: #c2255c;
    }
  `;

  private onToggleConfirm(e: CustomEvent<{ changeId: string; confirmed: boolean }>) {
    const next = new Set(this.confirmed);
    if (e.detail.confirmed) next.add(e.detail.changeId);
    else next.delete(e.detail.changeId);
    this.confirmed = next;
    // 取消任一高风险确认后立即退出发布状态
    if (!canPublish(this.changes, this.confirmed)) {
      this.published = false;
    }
  }

  private onJump(e: CustomEvent<{ blockId: string }>) {
    this.highlightBlockId = e.detail.blockId;
    this.updateComplete.then(() => {
      const selector = `#block-${CSS.escape(e.detail.blockId)}`;
      for (const page of this.renderRoot.querySelectorAll('doc-page')) {
        const el = page.shadowRoot?.querySelector(selector);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          break;
        }
      }
    });
  }

  private publish() {
    if (canPublish(this.changes, this.confirmed)) {
      this.published = true;
    }
  }

  render() {
    const allowed = canPublish(this.changes, this.confirmed);
    const pending = unconfirmedHighRisk(this.changes, this.confirmed);
    return html`
      <header>
        <h1>${this.doc.title} — 发布预览</h1>
        <span class="ver">当前 ${this.doc.version} ｜ 对比 ${docV1.version}</span>
      </header>
      <div
        class="layout"
        @toggle-confirm=${this.onToggleConfirm}
        @jump-to-block=${this.onJump}
      >
        <aside>
          <doc-toc .pages=${this.pagination.pages}></doc-toc>
          <div class="links">
            <h3>链接索引</h3>
            ${this.doc.links.map(
              (l) => html`<a href=${l.url} target="_blank" rel="noreferrer">${l.label}</a>`
            )}
          </div>
        </aside>
        <main>
          ${this.pagination.pages.map(
            (p) =>
              html`<doc-page
                .page=${p}
                .links=${this.doc.links}
                .highlightBlockId=${this.highlightBlockId}
              ></doc-page>`
          )}
        </main>
        <div class="panel">
          <change-list
            .changes=${this.changes}
            .confirmed=${this.confirmed}
            .pageOfBlock=${this.pagination.pageOfBlock}
          ></change-list>
          <div class="publish-bar">
            <button ?disabled=${!allowed} @click=${this.publish}>发布</button>
            ${this.published
              ? html`<div class="status ok">✔ 已发布（${this.doc.version}）</div>`
              : allowed
                ? html`<div class="status">全部高风险变更已确认，可以发布。</div>`
                : html`<div class="status blocked">
                    尚有 ${pending.length} 项高风险变更未确认，无法发布。
                  </div>`}
          </div>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'doc-previewer': DocPreviewer;
  }
}
