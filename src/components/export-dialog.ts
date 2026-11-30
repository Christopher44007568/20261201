import type { buildExport } from '../core/exporter';
import { escapeHtml } from './utils';

type ExportPayload = ReturnType<typeof buildExport>;

export class ExportDialog extends HTMLElement {
  private payload: ExportPayload | null = null;

  connectedCallback(): void {
    this.addEventListener('click', this.handleClick);
    this.addEventListener('keydown', this.handleKeydown);
    this.render();
  }

  disconnectedCallback(): void {
    this.removeEventListener('click', this.handleClick);
    this.removeEventListener('keydown', this.handleKeydown);
  }

  open(payload: ExportPayload): void {
    this.payload = payload;
    this.render();
    this.querySelector<HTMLElement>('[data-export-dialog]')?.focus();
  }

  close(): void {
    this.payload = null;
    this.render();
  }

  private handleKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && this.payload) this.close();
  };

  private handleClick = (event: Event): void => {
    const target = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-action]',
    );
    if (!target) return;
    if (
      target.classList.contains('dialog-backdrop') &&
      event.target !== target
    ) {
      return;
    }
    if (target.dataset.action === 'close-export') this.close();
    if (target.dataset.action === 'download-export') {
      this.dispatchEvent(
        new CustomEvent('download-export', { bubbles: true, composed: true }),
      );
    }
  };

  private render(): void {
    if (!this.payload) {
      this.innerHTML = '';
      return;
    }
    const payload = this.payload;
    const conflicts = payload.groups.flatMap((group) =>
      group.unresolvedConflicts.map((conflict) => ({
        group: group.businessKeyLabel,
        ...conflict,
      })),
    );
    const locationCount = payload.groups.reduce(
      (total, group) =>
        total +
        group.fields.reduce(
          (fieldTotal, field) => fieldTotal + field.sourceLocations.length,
          0,
        ),
      0,
    );

    this.innerHTML = `
      <div class="dialog-backdrop" data-action="close-export">
        <section
          class="export-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-title"
          tabindex="-1"
          data-export-dialog
        >
          <header class="export-dialog__head">
            <div>
              <p class="eyebrow">AUDIT PACKAGE · MERGE REVIEW/V1</p>
              <h2 id="export-title">导出合并审阅结果</h2>
              <p>JSON 包包含全部来源位置、字段决策、引用解析与未解决冲突。</p>
            </div>
            <button class="icon-button" data-action="close-export" aria-label="关闭导出预览">×</button>
          </header>

          <div class="export-stats">
            <div><span>对齐分组</span><b>${payload.summary.groupCount}</b></div>
            <div><span>已确认字段</span><b>${payload.summary.confirmedFields}</b></div>
            <div><span>来源位置</span><b>${locationCount}</b></div>
            <div class="${conflicts.length ? 'has-conflict' : ''}">
              <span>未解决冲突</span><b>${conflicts.length}</b>
            </div>
            <div class="${payload.summary.invalidatedDecisions ? 'has-stale' : ''}">
              <span>失效决策</span><b>${payload.summary.invalidatedDecisions}</b>
            </div>
          </div>

          <div class="export-columns">
            <section class="export-section">
              <div class="export-section__head">
                <span>未解决冲突</span><b>${conflicts.length}</b>
              </div>
              <div class="export-conflict-list">
                ${
                  conflicts.length
                    ? conflicts
                        .slice(0, 12)
                        .map(
                          (conflict) => `
                            <div>
                              <span>${escapeHtml(conflict.group)}</span>
                              <strong>${escapeHtml(conflict.fieldLabel)}</strong>
                              <p>${conflict.values
                                .map(
                                  (value) =>
                                    `「${escapeHtml(value.value)}」×${value.locations.length}`,
                                )
                                .join(' · ')}</p>
                            </div>`,
                        )
                        .join('')
                    : '<p class="empty-copy">没有未解决字段冲突。</p>'
                }
              </div>
            </section>
            <section class="export-section">
              <div class="export-section__head">
                <span>失效决定审计</span><b>${payload.invalidatedDecisions.length}</b>
              </div>
              <div class="export-conflict-list">
                ${
                  payload.invalidatedDecisions.length
                    ? payload.invalidatedDecisions
                        .slice(0, 8)
                        .map(
                          (decision) => `
                            <div>
                              <span>${escapeHtml(decision.oldKeyValues.join(' / ') || decision.membership)}</span>
                              <strong>${escapeHtml(decision.fieldLabel)}</strong>
                              <p>${escapeHtml(decision.reason)}</p>
                            </div>`,
                        )
                        .join('')
                    : '<p class="empty-copy">尚未产生失效决策。</p>'
                }
              </div>
            </section>
          </div>

          <div class="export-guarantees">
            <span>包含每个字段的全部候选来源行号与字段路径</span>
            <span>包含选中值、引用 ID、解析状态与约束结论</span>
            <span>包含未解决冲突值和历史失效决策</span>
          </div>

          <details class="json-preview">
            <summary>预览 JSON 结构</summary>
            <pre>${escapeHtml(JSON.stringify(payload, null, 2).slice(0, 7000))}</pre>
          </details>

          <footer class="export-dialog__footer">
            <p><i></i>纯浏览器本地数据，无网络请求</p>
            <div>
              <button class="text-button" data-action="close-export">取消</button>
              <button class="primary-button" data-action="download-export">
                下载 JSON
                <span aria-hidden="true">↓</span>
              </button>
            </div>
          </footer>
        </section>
      </div>
    `;
  }
}

customElements.define('export-dialog', ExportDialog);
