import { LitElement, css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { StoreController } from '../state/lit-controller.js';
import { buildTreeView, downloadJson } from '../core/export.js';

@customElement('export-panel')
export class ExportPanel extends LitElement {
  static override styles = css`
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 12px;
    }
    .card {
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 16px;
      background: var(--bg);
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    h3 {
      margin: 0;
      font-size: 14px;
    }
    p {
      margin: 0;
      font-size: 12px;
      color: var(--muted);
      flex: 1;
    }
    .note {
      margin-top: 14px;
      font-size: 12px;
      color: var(--muted);
    }
  `;

  private store = new StoreController(this);

  private exportIndex(): void {
    const state = this.store.state;
    if (!state.index) return;
    downloadJson('corpus-index.repaired.json', state.index);
  }

  private exportTree(): void {
    const result = this.store.state.result;
    if (!result) return;
    downloadJson('corpus-segment-tree.json', {
      schemaVersion: 1,
      generatedAt: result.generatedAt,
      tree: buildTreeView(result),
    });
  }

  private exportIssues(): void {
    const result = this.store.state.result;
    if (!result) return;
    downloadJson('corpus-issues.json', {
      generatedAt: result.generatedAt,
      stats: result.stats,
      issues: result.issues,
    });
  }

  override render() {
    const result = this.store.state.result;
    if (!result) return html`<p class="muted">重建后才能导出新的索引。</p>`;
    return html`
      <div class="grid">
        <div class="card">
          <h3>新分段索引 JSON</h3>
          <p>包含扁平 paragraphIndex（段落 id → 唯一父章节）、章节、段落、文件与问题清单。</p>
          <button class="primary" @click=${() => this.exportIndex()}>下载 corpus-index.repaired.json</button>
        </div>
        <div class="card">
          <h3>嵌套分段树 JSON</h3>
          <p>按父子关系先序嵌套的章节树，含占位章节与子树段落计数，便于人工核对。</p>
          <button @click=${() => this.exportTree()}>下载 corpus-segment-tree.json</button>
        </div>
        <div class="card">
          <h3>问题清单 JSON</h3>
          <p>仅导出悬空引用、重复哈希、缺失章节等问题，原始数据不做自动删除。</p>
          <button @click=${() => this.exportIssues()}>下载 corpus-issues.json</button>
        </div>
      </div>
      <p class="note">
        所有导出均通过浏览器本地 Blob 下载完成，应用不连接后端、模型 API、云存储或平台账号。
      </p>
    `;
  }
}
