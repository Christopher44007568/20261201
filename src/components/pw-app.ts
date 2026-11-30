import { LitElement, html, css } from 'lit';
import { store } from '../core/store.js';
import { panelStyles } from './shared-styles.js';

type Tab = 'tables' | 'policy' | 'preview' | 'apply' | 'vault';

const TABS: { id: Tab; label: string }[] = [
  { id: 'tables', label: '① 数据表' },
  { id: 'policy', label: '② 映射策略' },
  { id: 'preview', label: '③ 预览' },
  { id: 'apply', label: '④ 批量应用' },
  { id: 'vault', label: '⑤ 令牌库' },
];

export class PwApp extends LitElement {
  static styles = [
    panelStyles,
    css`
      :host {
        display: block;
        max-width: 1100px;
        margin: 0 auto;
        padding: 20px 16px 60px;
      }
      header h1 {
        font-size: 20px;
        margin: 0 0 4px;
      }
      nav {
        display: flex;
        gap: 8px;
        margin: 16px 0;
        flex-wrap: wrap;
      }
      nav button {
        border-radius: 999px;
        padding: 6px 16px;
      }
      nav button.active {
        background: #2563eb;
        border-color: #2563eb;
        color: #fff;
      }
    `,
  ];

  static properties = { tab: { state: true } };
  tab: Tab = 'tables';

  private unsubscribe = () => {};

  connectedCallback(): void {
    super.connectedCallback();
    this.unsubscribe = store.subscribe(() => this.requestUpdate());
  }

  disconnectedCallback(): void {
    this.unsubscribe();
    super.disconnectedCallback();
  }

  render() {
    return html`
      <header>
        <h1>跨表假名化工作台</h1>
        <p class="muted">
          纯浏览器本地运行：不连接后端、模型 API、云存储或平台账号。当前盐：
          <code>${store.state.config.salt}</code>，共 ${store.state.tables.length} 张表。
        </p>
      </header>
      <nav>
        ${TABS.map(
          (t) => html`
            <button
              class=${this.tab === t.id ? 'active' : ''}
              @click=${() => (this.tab = t.id)}
            >
              ${t.label}
            </button>
          `,
        )}
      </nav>
      ${this.tab === 'tables'
        ? html`<table-manager></table-manager>`
        : this.tab === 'policy'
          ? html`<policy-panel></policy-panel>`
          : this.tab === 'preview'
            ? html`<preview-panel></preview-panel>`
            : this.tab === 'apply'
              ? html`<apply-panel></apply-panel>`
              : html`<vault-panel></vault-panel>`}
    `;
  }
}

customElements.define('pw-app', PwApp);
