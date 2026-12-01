import { LitElement, css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { StoreController } from '../state/lit-controller.js';

@customElement('files-panel')
export class FilesPanel extends LitElement {
  static override styles = css`
    .table-wrap {
      max-height: 460px;
      overflow: auto;
      border: 1px solid var(--border);
      border-radius: 8px;
    }
    .dangling {
      color: var(--error);
      font-weight: 600;
    }
    .unused {
      color: var(--warning);
    }
  `;

  private store = new StoreController(this);

  override render() {
    const result = this.store.state.result;
    if (!result) return html`<p class="muted">重建后在此查看文件清单与引用关系。</p>`;
    return html`
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th style="width: 140px">文件 id</th>
              <th>路径</th>
              <th style="width: 110px">大小</th>
              <th style="width: 110px">引用段落数</th>
              <th style="width: 120px">状态</th>
            </tr>
          </thead>
          <tbody>
            ${result.files.map((file) => {
              const isDangling = file.path.startsWith('（悬空文件）');
              return html`
                <tr>
                  <td class="mono">${file.id}</td>
                  <td class=${isDangling ? 'dangling' : ''}>${file.path}</td>
                  <td class="mono">${file.size === null ? '—' : file.size.toLocaleString()}</td>
                  <td class="mono">${file.referencedBy.length}</td>
                  <td>
                    ${isDangling
                      ? html`<span class="badge error">悬空文件</span>`
                      : file.referencedBy.length === 0
                        ? html`<span class="badge warning unused">未被引用</span>`
                        : html`<span class="badge info">正常</span>`}
                  </td>
                </tr>
              `;
            })}
          </tbody>
        </table>
      </div>
    `;
  }
}
