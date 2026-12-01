import { LitElement, css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { StoreController } from '../state/lit-controller.js';
import './source-panel.js';
import './stats-bar.js';
import './issues-panel.js';
import './tree-panel.js';
import './search-panel.js';
import './files-panel.js';
import './export-panel.js';

type TabId = 'sources' | 'issues' | 'tree' | 'search' | 'files' | 'export';

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'sources', label: '数据输入' },
  { id: 'issues', label: '结构问题' },
  { id: 'tree', label: '分段树' },
  { id: 'search', label: '段落搜索' },
  { id: 'files', label: '文件清单' },
  { id: 'export', label: '导出' },
];

@customElement('app-root')
export class AppRoot extends LitElement {
  static override styles = css`
    .shell {
      max-width: 1280px;
      margin: 0 auto;
      padding: 24px 20px 48px;
    }
    header {
      display: flex;
      align-items: baseline;
      gap: 14px;
      flex-wrap: wrap;
      margin-bottom: 18px;
    }
    h1 {
      margin: 0;
      font-size: 22px;
    }
    .offline {
      font-size: 12px;
      color: var(--muted);
      border: 1px solid var(--border);
      border-radius: 999px;
      padding: 3px 10px;
    }
    nav {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
      margin-bottom: 16px;
      border-bottom: 1px solid var(--border);
    }
    .tab {
      border: none;
      border-bottom: 2px solid transparent;
      border-radius: 0;
      background: none;
      padding: 10px 14px;
      color: var(--muted);
    }
    .tab.active {
      color: var(--accent);
      border-bottom-color: var(--accent);
      font-weight: 600;
    }
    section {
      padding: 18px;
    }
    .section-title {
      margin: 0 0 14px;
      font-size: 15px;
    }
    stats-bar {
      display: block;
      margin-bottom: 18px;
    }
  `;

  private store = new StoreController(this);
  @state() private tab: TabId = 'sources';

  override render() {
    const result = this.store.state.result;
    return html`
      <div class="shell">
        <header>
          <h1>离线语料分段清单修复器</h1>
          <span class="offline">纯本地运行 · 无后端 / 无模型 API / 无云存储 / 无账号</span>
        </header>

        ${result ? html`<stats-bar></stats-bar>` : null}

        <nav>
          ${TABS.map(
            (tab) => html`
              <button
                class="tab ${this.tab === tab.id ? 'active' : ''}"
                @click=${() => (this.tab = tab.id)}
              >
                ${tab.label}
                ${tab.id === 'issues' && result && result.stats.errorCount > 0
                  ? html`<span class="badge error" style="margin-left: 6px">${result.stats.errorCount}</span>`
                  : null}
              </button>
            `,
          )}
        </nav>

        <section class="panel">
          ${this.renderTab()}
        </section>
      </div>
    `;
  }

  private renderTab() {
    switch (this.tab) {
      case 'sources':
        return html`<h2 class="section-title">合并章节 JSON、段落索引与文件清单</h2><source-panel></source-panel>`;
      case 'issues':
        return html`<h2 class="section-title">悬空引用与结构问题（只列出，不自动删除）</h2><issues-panel></issues-panel>`;
      case 'tree':
        return html`<h2 class="section-title">重建后的分段树</h2><tree-panel></tree-panel>`;
      case 'search':
        return html`<h2 class="section-title">段落全文搜索</h2><search-panel></search-panel>`;
      case 'files':
        return html`<h2 class="section-title">文件清单与引用关系</h2><files-panel></files-panel>`;
      case 'export':
        return html`<h2 class="section-title">导出新的索引</h2><export-panel></export-panel>`;
      default:
        return null;
    }
  }
}
