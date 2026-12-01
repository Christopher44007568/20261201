import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { Page } from '../data/types.js';

interface TocEntry {
  sectionId: string;
  title: string;
  page: number;
  anchorBlockId: string;
}

/** 目录：节标题 + 页码，点击滚动到预览对应位置 */
@customElement('doc-toc')
export class DocToc extends LitElement {
  @property({ attribute: false }) pages: Page[] = [];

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
    button {
      display: flex;
      justify-content: space-between;
      width: 100%;
      padding: 6px 8px;
      border: none;
      background: none;
      font-size: 14px;
      text-align: left;
      cursor: pointer;
      border-radius: 6px;
      color: #1a1a2e;
    }
    button:hover {
      background: #eef1ff;
    }
    .page-no {
      color: #888;
      font-variant-numeric: tabular-nums;
    }
  `;

  private get entries(): TocEntry[] {
    const seen = new Set<string>();
    const out: TocEntry[] = [];
    for (const page of this.pages) {
      for (const b of page.blocks) {
        if (!seen.has(b.sectionId)) {
          seen.add(b.sectionId);
          out.push({
            sectionId: b.sectionId,
            title: b.sectionTitle,
            page: page.pageNumber,
            anchorBlockId: b.id
          });
        }
      }
    }
    return out;
  }

  private jump(anchorBlockId: string) {
    this.dispatchEvent(
      new CustomEvent('jump-to-block', {
        detail: { blockId: anchorBlockId },
        bubbles: true,
        composed: true
      })
    );
  }

  render() {
    return html`
      <h3>目录</h3>
      ${this.entries.map(
        (e) => html`
          <button @click=${() => this.jump(e.anchorBlockId)}>
            <span>${e.title}</span>
            <span class="page-no">第 ${e.page} 页</span>
          </button>
        `
      )}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'doc-toc': DocToc;
  }
}
