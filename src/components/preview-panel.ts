import { LitElement, html } from 'lit';
import { store } from '../core/store.js';
import { Pseudonymizer } from '../core/pseudonymizer.js';
import { panelStyles } from './shared-styles.js';
import type { EngineRun } from '../core/pseudonymizer.js';

const PREVIEW_ROWS = 5;

export class PreviewPanel extends LitElement {
  static styles = [panelStyles];
  static properties = {
    run: { state: true },
    error: { state: true },
  };

  run: EngineRun | null = null;
  error = '';

  private unsubscribe = () => {};

  connectedCallback(): void {
    super.connectedCallback();
    this.unsubscribe = store.subscribe(() => {
      this.run = null; // 配置或数据变化后需重新生成预览
      this.requestUpdate();
    });
  }

  disconnectedCallback(): void {
    this.unsubscribe();
    super.disconnectedCallback();
  }

  private generate(): void {
    try {
      const engine = new Pseudonymizer(store.state.config, store.vault);
      this.run = engine.previewBatch(store.state.tables);
      this.error = '';
    } catch (err) {
      this.run = null;
      this.error = (err as Error).message;
    }
  }

  render() {
    const tables = store.state.tables;
    if (tables.length === 0) {
      return html`<div class="panel"><h2>预览</h2><p class="muted">请先在「数据表」中导入数据。</p></div>`;
    }
    return html`
      <div class="panel">
        <h2>脱敏预览（不产生任何持久写入）</h2>
        <button class="primary" @click=${this.generate}>生成预览</button>
        ${this.run
          ? html`<span class="muted">
              解决碰撞 ${this.run.collisionsResolved} 处；缺值保留 ${this.run.skippedMissing} 处；
              将新增令牌 ${this.run.newTokens.length} 个（预览不会写入令牌库）
            </span>`
          : ''}
        ${this.error ? html`<p class="err">${this.error}</p>` : ''}
      </div>
      ${this.run
        ? this.run.results.map((res, ti) => {
            const original = tables[ti];
            return html`
              <div class="panel">
                <h3>${res.tableName} <span class="muted">（左原值 → 右别名，前 ${PREVIEW_ROWS} 行）</span></h3>
                <div class="scroll">
                  <table>
                    <thead>
                      <tr>
                        ${res.columns.map((c) => html`<th>${c}</th>`)}
                      </tr>
                    </thead>
                    <tbody>
                      ${res.rows.slice(0, PREVIEW_ROWS).map(
                        (row, ri) => html`
                          <tr>
                            ${row.map((cell, ci) => {
                              const orig = original.rows[ri]?.[ci] ?? '';
                              const changed = orig !== cell;
                              return html`<td>
                                ${changed
                                  ? html`<span class="muted">${orig || '（空）'}</span>
                                      → <strong>${cell || '（空）'}</strong>`
                                  : cell || html`<span class="muted">（空）</span>`}
                              </td>`;
                            })}
                          </tr>
                        `,
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            `;
          })
        : ''}
    `;
  }
}

customElements.define('preview-panel', PreviewPanel);
