import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { DocLink, Page } from '../data/types.js';

/** 渲染单个页面：块内容、页内脚注、页码 */
@customElement('doc-page')
export class DocPage extends LitElement {
  @property({ attribute: false }) page!: Page;
  @property({ attribute: false }) links: DocLink[] = [];
  @property({ type: String }) highlightBlockId = '';

  static styles = css`
    :host {
      display: block;
    }
    .sheet {
      position: relative;
      background: #fff;
      border: 1px solid #e2e4ea;
      border-radius: 8px;
      padding: 32px 36px 48px;
      margin-bottom: 20px;
      box-shadow: 0 1px 3px rgba(20, 20, 60, 0.06);
      min-height: 420px;
    }
    h2 {
      font-size: 18px;
      margin: 0 0 12px;
      padding-bottom: 8px;
      border-bottom: 2px solid #3b5bdb;
      color: #1a1a2e;
    }
    p,
    li,
    .note {
      font-size: 14px;
      line-height: 1.8;
      color: #2b2b3a;
    }
    .note {
      background: #fff8e6;
      border-left: 3px solid #f0b429;
      padding: 8px 12px;
      border-radius: 4px;
    }
    a {
      color: #3b5bdb;
    }
    sup {
      color: #d6336c;
      font-weight: 600;
    }
    .block {
      border-radius: 4px;
      transition: background 0.3s;
    }
    .block.highlight {
      background: #ffe9a8;
      outline: 2px solid #f0b429;
    }
    .footnotes {
      margin-top: 24px;
      padding-top: 8px;
      border-top: 1px solid #ddd;
      font-size: 12px;
      color: #666;
    }
    .pageno {
      position: absolute;
      bottom: 12px;
      left: 0;
      right: 0;
      text-align: center;
      font-size: 12px;
      color: #999;
    }
  `;

  private linkOf(id: string) {
    return this.links.find((l) => l.id === id);
  }

  private renderBlock(block: Page['blocks'][number], showHeading: boolean) {
    const highlighted = this.highlightBlockId === block.id;
    const cls = highlighted ? 'block highlight' : 'block';
    const footnoteMarks = (block.footnoteIds ?? []).map((fid) => {
      const idx = this.page.footnotes.findIndex((f) => f.id === fid);
      const text = idx >= 0 ? this.page.footnotes[idx].text : '';
      return html`<sup title=${text}>[${idx >= 0 ? idx + 1 : '?'}]</sup>`;
    });
    const linkMarks = (block.linkIds ?? []).map((lid) => {
      const link = this.linkOf(lid);
      return link
        ? html` <a href=${link.url} target="_blank" rel="noreferrer">${link.label}</a>`
        : '';
    });
    const body =
      block.type === 'list'
        ? html`<ul class=${cls} id="block-${block.id}">
            ${block.text.split('\n').map((item) => html`<li>${item}</li>`)}
          </ul>`
        : block.type === 'note'
          ? html`<div class="note ${cls}" id="block-${block.id}">
              ${block.text}${linkMarks}${footnoteMarks}
            </div>`
          : html`<p class=${cls} id="block-${block.id}">
              ${block.text}${linkMarks}${footnoteMarks}
            </p>`;
    return html`${showHeading ? html`<h2>${block.sectionTitle}</h2>` : ''}${body}`;
  }

  render() {
    const seenSections = new Set<string>();
    return html`
      <div class="sheet">
        ${this.page.blocks.map((b) => {
          const showHeading = !seenSections.has(b.sectionId);
          seenSections.add(b.sectionId);
          return this.renderBlock(b, showHeading);
        })}
        ${this.page.footnotes.length
          ? html`<div class="footnotes">
              ${this.page.footnotes.map(
                (f, i) => html`<div>[${i + 1}] ${f.text}</div>`
              )}
            </div>`
          : ''}
        <div class="pageno">— 第 ${this.page.pageNumber} 页 —</div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'doc-page': DocPage;
  }
}
