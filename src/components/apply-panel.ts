import { LitElement, html, css } from 'lit';
import { store } from '../core/store.js';
import { BatchAbortedError, Pseudonymizer } from '../core/pseudonymizer.js';
import { serializeCsv } from '../core/csv.js';
import { panelStyles } from './shared-styles.js';

type Phase = 'idle' | 'running' | 'done' | 'aborted' | 'failed';

export class ApplyPanel extends LitElement {
  static styles = [
    panelStyles,
    css`
      progress {
        width: 100%;
        height: 14px;
      }
      .actions {
        display: flex;
        gap: 10px;
        margin: 10px 0;
      }
    `,
  ];

  static properties = {
    phase: { state: true },
    progressText: { state: true },
    progressValue: { state: true },
    progressMax: { state: true },
    message: { state: true },
  };

  phase: Phase = 'idle';
  progressText = '';
  progressValue = 0;
  progressMax = 1;
  message = '';

  private abort: AbortController | null = null;
  private unsubscribe = () => {};

  connectedCallback(): void {
    super.connectedCallback();
    this.unsubscribe = store.subscribe(() => this.requestUpdate());
  }

  disconnectedCallback(): void {
    this.unsubscribe();
    super.disconnectedCallback();
  }

  private async apply(): Promise<void> {
    const tables = store.state.tables;
    if (tables.length === 0 || this.phase === 'running') return;
    this.phase = 'running';
    this.message = '';
    this.progressMax = tables.length;
    this.progressValue = 0;
    this.abort = new AbortController();
    const engine = new Pseudonymizer(store.state.config, store.vault);
    try {
      // 原子性：runBatchAsync 内部任一表失败或取消都会回滚令牌库，
      // 结果仅在全部成功后一次性写入 store，不会留下半脱敏输出。
      const run = await engine.runBatchAsync(
        tables,
        this.abort.signal,
        (done, total, name) => {
          this.progressValue = done;
          this.progressText = `已完成 ${done}/${total}：${name}`;
        },
      );
      store.setLastRun(run.results, {
        collisions: run.collisionsResolved,
        missing: run.skippedMissing,
        newTokens: run.newTokens.length,
      });
      this.phase = 'done';
      this.message = `全部 ${tables.length} 张表处理成功：解决碰撞 ${run.collisionsResolved} 处，缺值保留 ${run.skippedMissing} 处，新增令牌 ${run.newTokens.length} 个。`;
    } catch (err) {
      if (err instanceof BatchAbortedError) {
        this.phase = 'aborted';
        this.message = '已取消：未写入任何结果，原始数据与预览状态保持不变。';
      } else {
        this.phase = 'failed';
        this.message = `批量应用失败并已整体回滚：${(err as Error).message}`;
      }
    } finally {
      this.abort = null;
    }
  }

  private cancel(): void {
    this.abort?.abort();
  }

  private download(tableId: string, name: string): void {
    const res = store.state.lastRun?.find((r) => r.tableId === tableId);
    if (!res) return;
    const csv = serializeCsv([res.columns, ...res.rows]);
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name.replace(/\.csv$/i, '') + '.masked.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  render() {
    const { tables, lastRun, lastRunStats } = store.state;
    return html`
      <div class="panel">
        <h2>批量应用</h2>
        <p class="muted">
          原子执行：任一步失败或取消都会整体回滚，不会留下半脱敏文件；结果仅在全部成功后可下载。
        </p>
        <div class="actions">
          <button
            class="primary"
            ?disabled=${tables.length === 0 || this.phase === 'running'}
            @click=${this.apply}
          >
            开始批量应用（${tables.length} 张表）
          </button>
          <button class="danger" ?disabled=${this.phase !== 'running'} @click=${this.cancel}>
            取消
          </button>
        </div>
        ${this.phase === 'running'
          ? html`<progress .value=${String(this.progressValue)} max=${this.progressMax}></progress>
              <p>${this.progressText}</p>`
          : ''}
        ${this.message
          ? html`<p class=${this.phase === 'done' ? 'ok' : this.phase === 'failed' ? 'err' : 'warn'}>
              ${this.message}
            </p>`
          : ''}
      </div>
      ${lastRun && lastRunStats
        ? html`
            <div class="panel">
              <h2>输出文件（全部成功后才生成）</h2>
              ${lastRun.map(
                (r) => html`
                  <p>
                    <strong>${r.tableName}</strong>
                    <span class="muted">${r.rows.length} 行</span>
                    <button @click=${() => this.download(r.tableId, r.tableName)}>
                      下载脱敏 CSV
                    </button>
                  </p>
                `,
              )}
            </div>
          `
        : ''}
    `;
  }
}

customElements.define('apply-panel', ApplyPanel);
