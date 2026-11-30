import { LitElement, html, css } from 'lit';
import { AppStore, store } from '../core/store.js';
import { panelStyles } from './shared-styles.js';
import { isReversible, type PolicyKind } from '../core/types.js';

const POLICY_LABEL: Record<PolicyKind, string> = {
  token: '可逆令牌（写入令牌库，可还原）',
  fpe: '格式保留替换（不可逆）',
  hash: '加盐哈希（不可逆）',
};

const ROLES = [
  { key: 'name', label: '姓名' },
  { key: 'id', label: '编号/标识（含实体键）' },
  { key: 'address', label: '地址' },
] as const;

interface PendingSwitch {
  role: 'name' | 'id' | 'address';
  from: PolicyKind;
  to: PolicyKind;
}

export class PolicyPanel extends LitElement {
  static styles = [
    panelStyles,
    css`
      .dialog-mask {
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.45);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 10;
      }
      .dialog {
        background: #fff;
        border-radius: 10px;
        padding: 20px 24px;
        max-width: 440px;
        box-shadow: 0 20px 50px rgba(0, 0, 0, 0.25);
      }
      .dialog p {
        margin: 8px 0 16px;
        line-height: 1.6;
      }
      .dialog .actions {
        display: flex;
        gap: 10px;
        justify-content: flex-end;
      }
    `,
  ];

  static properties = {
    pending: { state: true },
    saltDraft: { state: true },
    saltConfirm: { state: true },
  };

  pending: PendingSwitch | null = null;
  saltDraft: string | null = null;
  saltConfirm = false;

  private unsubscribe = () => {};

  connectedCallback(): void {
    super.connectedCallback();
    this.unsubscribe = store.subscribe(() => this.requestUpdate());
  }

  disconnectedCallback(): void {
    this.unsubscribe();
    super.disconnectedCallback();
  }

  private onPolicyChange(role: 'name' | 'id' | 'address', ev: Event): void {
    const select = ev.target as HTMLSelectElement;
    const to = select.value as PolicyKind;
    const from = store.state.config.policies[role];
    if (AppStore.needsConfirm(from, to)) {
      // 可逆 <-> 不可逆：先还原选择，弹确认框
      select.value = from;
      this.pending = { role, from, to };
    } else {
      store.setPolicy(role, to);
    }
  }

  private confirmSwitch(purgeVault: boolean): void {
    if (!this.pending) return;
    const { role, from, to } = this.pending;
    if (purgeVault && isReversible(from)) {
      store.vault.clearRole(role);
      if (role === 'id') store.vault.clearRole('entityKey');
    }
    store.setPolicy(role, to);
    this.pending = null;
  }

  private onSaltApply(): void {
    const input = this.renderRoot.querySelector<HTMLInputElement>('#salt');
    const value = input?.value.trim() ?? '';
    if (!value || value === store.state.config.salt) return;
    this.saltDraft = value;
    this.saltConfirm = true;
  }

  private confirmSalt(): void {
    if (this.saltDraft) store.setSalt(this.saltDraft);
    this.saltDraft = null;
    this.saltConfirm = false;
  }

  render() {
    const { config } = store.state;
    return html`
      <div class="panel">
        <h2>固定盐</h2>
        <p class="muted">
          同一盐值下映射结果完全可重现；更换盐会使全部既有映射与令牌语义失效。
        </p>
        <input id="salt" type="text" .value=${config.salt} style="width:320px" />
        <button @click=${this.onSaltApply}>更换盐</button>
      </div>

      <div class="panel">
        <h2>字段策略</h2>
        ${ROLES.map(
          (r) => html`
            <p>
              <strong style="display:inline-block;width:180px">${r.label}</strong>
              <select
                .value=${config.policies[r.key]}
                @change=${(e: Event) => this.onPolicyChange(r.key, e)}
              >
                ${(Object.keys(POLICY_LABEL) as PolicyKind[]).map(
                  (p) => html`<option value=${p} ?selected=${p === config.policies[r.key]}>
                    ${POLICY_LABEL[p]}
                  </option>`,
                )}
              </select>
              <span class="badge">${isReversible(config.policies[r.key]) ? '可逆' : '不可逆'}</span>
            </p>
          `,
        )}
        <p class="muted">在可逆与不可逆策略之间切换时，系统会要求重新确认。</p>
      </div>

      ${this.pending
        ? html`
            <div class="dialog-mask">
              <div class="dialog">
                <h3>确认切换策略</h3>
                <p>
                  「${ROLES.find((r) => r.key === this.pending!.role)!.label}」将从
                  <strong>${isReversible(this.pending.from) ? '可逆' : '不可逆'}</strong> 切换为
                  <strong>${isReversible(this.pending.to) ? '可逆' : '不可逆'}</strong>。
                  ${isReversible(this.pending.from)
                    ? '切换后既有令牌可能无法继续对应新输出。'
                    : '切换为可逆后将开始记录令牌库。'}
                  是否继续？
                </p>
                <div class="actions">
                  <button @click=${() => (this.pending = null)}>取消</button>
                  ${isReversible(this.pending.from)
                    ? html`<button @click=${() => this.confirmSwitch(true)}>
                        切换并清空该字段令牌
                      </button>`
                    : ''}
                  <button class="primary" @click=${() => this.confirmSwitch(false)}>
                    确认切换
                  </button>
                </div>
              </div>
            </div>
          `
        : ''}
      ${this.saltConfirm
        ? html`
            <div class="dialog-mask">
              <div class="dialog">
                <h3>确认更换盐</h3>
                <p>
                  盐将从 <code>${config.salt}</code> 更换为 <code>${this.saltDraft}</code>。
                  所有基于旧盐的映射与预览将失效，且不可逆输出无法与旧结果对应。是否继续？
                </p>
                <div class="actions">
                  <button @click=${() => (this.saltConfirm = false)}>取消</button>
                  <button class="danger" @click=${this.confirmSalt}>确认更换</button>
                </div>
              </div>
            </div>
          `
        : ''}
    `;
  }
}

customElements.define('policy-panel', PolicyPanel);
