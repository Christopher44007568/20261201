import { LitElement, css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { StoreController } from '../state/lit-controller.js';
import type { Issue, Severity } from '../core/types.js';

const SEVERITY_LABELS: Record<Severity, string> = {
  error: '错误',
  warning: '警告',
  info: '提示',
};

@customElement('issues-panel')
export class IssuesPanel extends LitElement {
  static override styles = css`
    .toolbar {
      display: flex;
      gap: 8px;
      margin-bottom: 10px;
      flex-wrap: wrap;
      align-items: center;
    }
    .count {
      margin-left: auto;
      font-size: 12px;
      color: var(--muted);
    }
    .table-wrap {
      max-height: 360px;
      overflow: auto;
      border: 1px solid var(--border);
      border-radius: 8px;
    }
    .refs {
      font-size: 12px;
      color: var(--muted);
    }
    tr.error td:first-child {
      border-left: 3px solid var(--error);
    }
    tr.warning td:first-child {
      border-left: 3px solid var(--warning);
    }
    tr.info td:first-child {
      border-left: 3px solid var(--info);
    }
    .empty {
      padding: 24px;
      text-align: center;
      color: var(--muted);
    }
    .more {
      padding: 12px;
      text-align: center;
    }
  `;

  private store = new StoreController(this);
  @state() private severity: Severity | 'all' = 'all';
  @state() private codeFilter = 'all';
  @state() private visibleCount = 1000;
  private static readonly PAGE_SIZE = 1000;

  private get filtered(): Issue[] {
    const result = this.store.state.result;
    if (!result) return [];
    return result.issues.filter((issue) => {
      if (this.severity !== 'all' && issue.severity !== this.severity) return false;
      if (this.codeFilter !== 'all' && issue.code !== this.codeFilter) return false;
      return true;
    });
  }

  override render() {
    const result = this.store.state.result;
    if (!result) return html`<p class="muted">重建后在此查看结构问题。</p>`;
    const codes = [...new Set(result.issues.map((issue) => issue.code))];
    const filtered = this.filtered;
    const visible = filtered.slice(0, this.visibleCount);

    return html`
      <div class="toolbar">
        <select .value=${this.severity} @change=${(event: Event) => {
          this.severity = (event.target as HTMLSelectElement).value as Severity | 'all';
          this.visibleCount = IssuesPanel.PAGE_SIZE;
        }}>
          <option value="all">全部级别</option>
          <option value="error">错误</option>
          <option value="warning">警告</option>
          <option value="info">提示</option>
        </select>
        <select .value=${this.codeFilter} @change=${(event: Event) => {
          this.codeFilter = (event.target as HTMLSelectElement).value;
          this.visibleCount = IssuesPanel.PAGE_SIZE;
        }}>
          <option value="all">全部类型</option>
          ${codes.map((code) => html`<option value=${code}>${code}</option>`)}
        </select>
        <span class="count">显示 ${visible.length} / ${filtered.length} 条（共 ${result.issues.length} 条，仅列出，不会自动删除任何数据）</span>
      </div>
      <div class="table-wrap">
        ${filtered.length === 0
          ? html`<div class="empty">当前过滤条件下没有问题</div>`
          : html`
              <table>
                <thead>
                  <tr>
                    <th style="width: 80px">级别</th>
                    <th style="width: 180px">类型</th>
                    <th>说明</th>
                    <th style="width: 240px">引用</th>
                  </tr>
                </thead>
                <tbody>
                  ${visible.map(
                    (issue) => html`
                      <tr class=${issue.severity}>
                        <td><span class="badge ${issue.severity}">${SEVERITY_LABELS[issue.severity]}</span></td>
                        <td class="mono">${issue.code}</td>
                        <td>${issue.message}</td>
                        <td class="refs mono">${this.renderRefs(issue)}</td>
                      </tr>
                    `,
                  )}
                </tbody>
              </table>
              ${filtered.length > visible.length
                ? html`
                    <div class="more">
                      <button
                        @click=${() => (this.visibleCount += IssuesPanel.PAGE_SIZE)}
                      >
                        显示更多（剩余 ${filtered.length - visible.length} 条）
                      </button>
                    </div>
                  `
                : null}
            `}
      </div>
    `;
  }

  private renderRefs(issue: Issue): string {
    const parts: string[] = [];
    if (issue.refs.chapterId) parts.push(`chapter=${issue.refs.chapterId}`);
    if (issue.refs.paragraphId) parts.push(`paragraph=${issue.refs.paragraphId}`);
    if (issue.refs.fileId) parts.push(`file=${issue.refs.fileId}`);
    if (issue.refs.hash) parts.push(`hash=${issue.refs.hash}`);
    if (issue.refs.extra) parts.push(issue.refs.extra);
    return parts.join(' · ') || '—';
  }
}
