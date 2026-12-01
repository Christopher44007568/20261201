import { LitElement, css, html, nothing } from 'lit';
import { customElement, query, state } from 'lit/decorators.js';
import { StoreController } from '../state/lit-controller.js';
import type { RebuiltParagraph } from '../core/types.js';
import './virtual-list.js';

interface SearchRow {
  id: string;
  paragraph: RebuiltParagraph;
  score: number;
}

@customElement('search-panel')
export class SearchPanel extends LitElement {
  static override styles = css`
    .toolbar {
      display: flex;
      gap: 8px;
      margin-bottom: 10px;
      align-items: center;
      flex-wrap: wrap;
    }
    input {
      flex: 1;
      min-width: 220px;
    }
    .meta {
      font-size: 12px;
      color: var(--muted);
    }
    mark {
      background: var(--warning-soft);
      color: var(--warning);
      border-radius: 3px;
      padding: 0 2px;
    }
    .pid {
      flex: 0 0 130px;
      color: var(--muted);
    }
    .cid {
      flex: 0 0 150px;
    }
    .text {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .flag {
      flex: 0 0 auto;
      display: flex;
      gap: 4px;
    }
    .mini {
      font-size: 10px;
      border-radius: 4px;
      padding: 1px 5px;
    }
    .mini.error {
      background: var(--error-soft);
      color: var(--error);
    }
    .mini.warning {
      background: var(--warning-soft);
      color: var(--warning);
    }
  `;

  private store = new StoreController(this);
  @state() private query = '';
  @state() private rows: SearchRow[] = [];
  @state() private searched = false;
  @query('input') private input!: HTMLInputElement;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;

  private onInput(): void {
    this.query = this.input.value;
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => this.runSearch(), 180);
  }

  private runSearch(): void {
    const state = this.store.state;
    if (!state.result) return;
    const paragraphMap = new Map(state.result.paragraphs.map((paragraph) => [paragraph.id, paragraph]));
    const hits = state.searchEngine.search(this.query, 500);
    this.rows = hits
      .map((hit) => {
        const paragraph = paragraphMap.get(hit.id);
        return paragraph ? { id: hit.id, paragraph, score: hit.score } : null;
      })
      .filter((row): row is SearchRow => row !== null);
    this.searched = true;
  }

  private highlight(text: string) {
    const terms = this.query
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (terms.length === 0) return text;
    const escaped = terms.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const pattern = new RegExp(`(${escaped.join('|')})`, 'gi');
    const lowerTerms = new Set(terms.map((term) => term.toLowerCase()));
    return text.split(pattern).map((part) =>
      lowerTerms.has(part.toLowerCase()) ? html`<mark>${part}</mark>` : part,
    );
  }

  override render() {
    const result = this.store.state.result;
    if (!result) return html`<p class="muted">重建后可在此搜索全部段落。</p>`;

    return html`
      <div class="toolbar">
        <input
          type="search"
          placeholder="搜索段落 id、哈希或正文（支持中文子串与拉丁词，AND 语义）"
          .value=${this.query}
          @input=${() => this.onInput()}
        />
        <button @click=${() => this.runSearch()}>搜索</button>
        <span class="meta">
          索引 ${this.store.state.searchEngine.size.toLocaleString()} 段 ·
          ${this.searched ? `命中 ${this.rows.length} 条（上限 500）` : '输入关键词开始搜索'}
        </span>
      </div>
      <virtual-list
        .items=${this.rows}
        .renderRow=${(row: SearchRow) => this.renderRow(row)}
        .rowHeight=${40}
        .viewportHeight=${460}
      ></virtual-list>
    `;
  }

  private renderRow(row: SearchRow) {
    const paragraph = row.paragraph;
    return html`
      <span class="pid mono">${paragraph.id}</span>
      <span class="cid mono" title="父章节">${paragraph.chapterId}</span>
      <span class="text" title=${paragraph.text}>${this.highlight(paragraph.text) || nothing}</span>
      <span class="flag">
        ${paragraph.dangling ? html`<span class="mini error">悬空</span>` : null}
        ${paragraph.duplicateHash ? html`<span class="mini warning">重复哈希</span>` : null}
        ${paragraph.fileIds.length > 1 ? html`<span class="mini warning">跨文件</span>` : null}
      </span>
    `;
  }
}
