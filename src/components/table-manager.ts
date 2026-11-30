import { LitElement, html } from 'lit';
import { store } from '../core/store.js';
import { parseCsv } from '../core/csv.js';
import { sampleTables } from '../core/sample-data.js';
import { panelStyles } from './shared-styles.js';
import type { ColumnRole, LocalTable } from '../core/types.js';

const ROLE_OPTIONS: { value: ColumnRole; label: string }[] = [
  { value: 'none', label: '不脱敏' },
  { value: 'entityKey', label: '实体键（编号）' },
  { value: 'name', label: '姓名' },
  { value: 'id', label: '编号/标识' },
  { value: 'address', label: '地址' },
];

let tableSeq = 0;

export class TableManager extends LitElement {
  static styles = [panelStyles];
  static properties = { error: { state: true } };
  error = '';

  private unsubscribe = () => {};

  connectedCallback(): void {
    super.connectedCallback();
    this.unsubscribe = store.subscribe(() => this.requestUpdate());
  }

  disconnectedCallback(): void {
    this.unsubscribe();
    super.disconnectedCallback();
  }

  private loadSamples(): void {
    for (const t of sampleTables()) store.addTable({ ...t, id: `${t.id}-${++tableSeq}` });
  }

  private async onFile(ev: Event): Promise<void> {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      this.addCsv(file.name, text);
      this.error = '';
    } catch (err) {
      this.error = (err as Error).message;
    } finally {
      input.value = '';
    }
  }

  private onPaste(ev: Event): void {
    const ta = ev.target as HTMLTextAreaElement;
    const text = ta.value.trim();
    if (!text) return;
    try {
      this.addCsv(`粘贴数据-${++tableSeq}.csv`, text);
      ta.value = '';
      this.error = '';
    } catch (err) {
      this.error = (err as Error).message;
    }
  }

  private addCsv(name: string, text: string): void {
    const rows = parseCsv(text);
    if (rows.length < 2) throw new Error('CSV 至少需要表头与一行数据');
    const width = rows[0].length;
    if (rows.some((r) => r.length !== width)) throw new Error('CSV 行列数不一致');
    const table: LocalTable = {
      id: `t-${Date.now()}-${++tableSeq}`,
      name,
      columns: rows[0].map((h) => ({ name: h, role: guessRole(h) })),
      rows: rows.slice(1),
    };
    store.addTable(table);
  }

  private setRole(table: LocalTable, colIdx: number, role: ColumnRole): void {
    const columns = table.columns.map((c, i) => (i === colIdx ? { ...c, role } : c));
    store.updateTable({ ...table, columns });
  }

  render() {
    const tables = store.state.tables;
    return html`
      <div class="panel">
        <h2>导入本地数据表</h2>
        <p>
          <label class="badge" style="cursor:pointer">
            选择 CSV 文件
            <input type="file" accept=".csv,text/csv" hidden @change=${this.onFile} />
          </label>
          <button @click=${this.loadSamples}>载入示例三表</button>
        </p>
        <textarea
          rows="3"
          style="width:100%"
          placeholder="或在此粘贴 CSV 文本（首行为表头），失焦后自动导入"
          @change=${this.onPaste}
        ></textarea>
        ${this.error ? html`<p class="err">${this.error}</p>` : ''}
      </div>
      ${tables.map(
        (t) => html`
          <div class="panel">
            <h2>
              ${t.name}
              <span class="muted">（${t.rows.length} 行）</span>
              <button
                class="danger"
                style="float:right"
                @click=${() => store.removeTable(t.id)}
              >
                移除
              </button>
            </h2>
            <div class="scroll">
              <table>
                <thead>
                  <tr>
                    ${t.columns.map(
                      (c, i) => html`
                        <th>
                          ${c.name}<br />
                          <select
                            .value=${c.role}
                            @change=${(e: Event) =>
                              this.setRole(t, i, (e.target as HTMLSelectElement).value as ColumnRole)}
                          >
                            ${ROLE_OPTIONS.map(
                              (o) => html`<option value=${o.value} ?selected=${o.value === c.role}>
                                ${o.label}
                              </option>`,
                            )}
                          </select>
                        </th>
                      `,
                    )}
                  </tr>
                </thead>
                <tbody>
                  ${t.rows.slice(0, 5).map(
                    (r) => html`<tr>
                      ${r.map((cell) => html`<td>${cell || html`<span class="muted">（空）</span>`}</td>`)}
                    </tr>`,
                  )}
                </tbody>
              </table>
            </div>
            ${t.rows.length > 5 ? html`<p class="muted">仅预览前 5 行</p>` : ''}
            ${t.columns.some((c) => c.role === 'entityKey')
              ? ''
              : html`<p class="warn">⚠ 未指定实体键列：将按原值一致性映射，无法跨表关联同一实体。</p>`}
          </div>
        `,
      )}
    `;
  }
}

function guessRole(header: string): ColumnRole {
  const h = header.toLowerCase();
  if (/姓名|收件人|name/.test(h)) return 'name';
  if (/地址|住址|address/.test(h)) return 'address';
  if (/患者编号|实体|entity/.test(h)) return 'entityKey';
  if (/编号|单号|号码|id/.test(h)) return 'id';
  return 'none';
}

customElements.define('table-manager', TableManager);
