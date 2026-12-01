import { LitElement, css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { StoreController } from '../state/lit-controller.js';

@customElement('stats-bar')
export class StatsBar extends LitElement {
  static override styles = css`
    .stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 10px;
    }
    .stat {
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 10px 12px;
      background: var(--bg);
    }
    .value {
      font-size: 22px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .label {
      font-size: 12px;
      color: var(--muted);
      margin-top: 2px;
    }
    .timing {
      margin-top: 10px;
      font-size: 12px;
      color: var(--muted);
      display: flex;
      gap: 16px;
      flex-wrap: wrap;
    }
  `;

  private store = new StoreController(this);

  override render() {
    const { result, rebuildMs, indexBuildMs } = this.store.state;
    if (!result) {
      return html`<p class="muted">尚未重建：请加载三类 JSON 或使用内置示例。</p>`;
    }
    const stats = result.stats;
    const items: Array<[string, string | number]> = [
      ['章节总数', stats.chapterCount],
      ['段落总数', stats.paragraphCount],
      ['文件总数', stats.fileCount],
      ['占位章节', stats.placeholderChapterCount],
      ['孤儿段落', stats.orphanParagraphCount],
      ['悬空引用段落', stats.danglingParagraphCount],
      ['重复哈希组', stats.duplicateHashGroupCount],
      ['跨文件段落', stats.crossFileParagraphCount],
    ];
    return html`
      <div class="stats">
        ${items.map(
          ([label, value]) => html`
            <div class="stat">
              <div class="value">${typeof value === 'number' ? value.toLocaleString() : value}</div>
              <div class="label">${label}</div>
            </div>
          `,
        )}
      </div>
      <div class="timing">
        <span>重建耗时：${rebuildMs.toFixed(1)} ms</span>
        <span>搜索索引构建：${indexBuildMs.toFixed(1)} ms</span>
        <span>问题合计：${stats.issueCount}（错误 ${stats.errorCount} / 警告 ${stats.warningCount}）</span>
      </div>
    `;
  }
}
