import { LitElement, html } from 'lit';
import { store } from '../core/store.js';
import { panelStyles } from './shared-styles.js';

const ROLE_LABEL: Record<string, string> = {
  name: '姓名',
  id: '编号',
  entityKey: '实体键',
  address: '地址',
};

export class VaultPanel extends LitElement {
  static styles = [panelStyles];
  static properties = { message: { state: true }, confirmClear: { state: true } };

  message = '';
  confirmClear = false;

  private unsubscribe = () => {};

  connectedCallback(): void {
    super.connectedCallback();
    this.unsubscribe = store.subscribe(() => this.requestUpdate());
  }

  disconnectedCallback(): void {
    this.unsubscribe();
    super.disconnectedCallback();
  }

  private exportVault(): void {
    const blob = new Blob([store.vault.exportJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'token-vault.json';
    a.click();
    URL.revokeObjectURL(url);
    this.message = '令牌库已导出（请妥善保管，可用于还原可逆令牌）。';
  }

  private async importVault(ev: Event): Promise<void> {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const n = store.vault.importJson(await file.text());
      this.message = `已导入 ${n} 条令牌。`;
    } catch (err) {
      this.message = `导入失败：${(err as Error).message}`;
    } finally {
      input.value = '';
      this.requestUpdate();
    }
  }

  private clearAll(): void {
    store.vault.clearAll();
    this.confirmClear = false;
    this.message = '令牌库已清空，既有可逆令牌将无法再对应原值。';
    this.requestUpdate();
  }

  render() {
    const entries = store.vault.entries();
    return html`
      <div class="panel">
        <h2>可逆令牌库（仅存于浏览器本地存储）</h2>
        <p>
          <button @click=${this.exportVault} ?disabled=${entries.length === 0}>导出 JSON</button>
          <label class="badge" style="cursor:pointer">
            导入 JSON
            <input type="file" accept=".json" hidden @change=${this.importVault} />
          </label>
          ${this.confirmClear
            ? html`
                <span class="warn">确认清空全部 ${entries.length} 条令牌？此操作不可撤销。</span>
                <button class="danger" @click=${this.clearAll}>确认清空</button>
                <button @click=${() => (this.confirmClear = false)}>取消</button>
              `
            : html`<button class="danger" ?disabled=${entries.length === 0}
                @click=${() => (this.confirmClear = true)}>
                清空令牌库
              </button>`}
        </p>
        ${this.message ? html`<p class="muted">${this.message}</p>` : ''}
        ${entries.length === 0
          ? html`<p class="muted">暂无令牌。使用「可逆令牌」策略批量应用后会在此出现。</p>`
          : html`
              <div class="scroll">
                <table>
                  <thead>
                    <tr><th>令牌</th><th>字段</th><th>原值（库键）</th></tr>
                  </thead>
                  <tbody>
                    ${entries.slice(0, 200).map(
                      (e) => html`<tr>
                        <td><code>${e.token}</code></td>
                        <td>${ROLE_LABEL[e.role] ?? e.role}</td>
                        <td>${e.original}</td>
                      </tr>`,
                    )}
                  </tbody>
                </table>
              </div>
              ${entries.length > 200 ? html`<p class="muted">仅显示前 200 条，共 ${entries.length} 条。</p>` : ''}
            `}
      </div>
    `;
  }
}

customElements.define('vault-panel', VaultPanel);
