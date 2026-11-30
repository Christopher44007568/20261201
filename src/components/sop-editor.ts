import { LitElement, html, css, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { store, DeleteBlockReason } from '../store';
import { diffDocuments, DocDiff } from '../diff';
import { sharedStyles } from '../styles';
import './step-node';
import './materials-panel';
import './diff-dialog';

@customElement('sop-editor')
export class SopEditor extends LitElement {
  static styles = [
    sharedStyles,
    css`
      :host {
        display: block;
        max-width: 980px;
        margin: 0 auto;
        padding: 16px;
      }
      header {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
        margin-bottom: 12px;
      }
      header h1 {
        font-size: 18px;
        margin: 0;
      }
      .ver {
        background: #e3f0fc;
        color: #0b6bcb;
        border-radius: 999px;
        padding: 2px 10px;
        font-size: 12px;
      }
      .spacer {
        flex: 1;
      }
      .layout {
        display: grid;
        grid-template-columns: 1fr;
        gap: 12px;
      }
      .toast {
        position: fixed;
        bottom: 24px;
        left: 50%;
        transform: translateX(-50%);
        background: #323f4b;
        color: #fff;
        padding: 8px 16px;
        border-radius: 8px;
        z-index: 200;
      }
      .mask {
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.45);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 100;
      }
      .box {
        background: #fff;
        border-radius: 10px;
        width: min(560px, 92vw);
        padding: 18px 20px;
      }
      .reason {
        padding: 6px 0;
        border-bottom: 1px solid #eef2f6;
      }
    `,
  ];

  @state() private diff: DocDiff | null = null;
  @state() private deleteBlock: { title: string; reasons: DeleteBlockReason[] } | null = null;
  @state() private toast: string | null = null;
  private toastTimer = 0;

  connectedCallback() {
    super.connectedCallback();
    store.addEventListener('change', this.onStoreChange);
    this.addEventListener('sop-toast', this.onToast as EventListener);
    this.addEventListener('sop-add-child', this.onAddChild as EventListener);
    this.addEventListener('sop-delete-step', this.onDeleteStep as EventListener);
    this.addEventListener('sop-diff-close', this.onDiffClose as EventListener);
  }

  disconnectedCallback() {
    store.removeEventListener('change', this.onStoreChange);
    super.disconnectedCallback();
  }

  private onStoreChange = () => this.requestUpdate();

  private onToast = (e: CustomEvent<string>) => {
    this.toast = e.detail;
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => (this.toast = null), 3200);
  };

  private onAddChild = (e: CustomEvent<string>) => {
    store.addStep(e.detail);
  };

  private onDeleteStep = (e: CustomEvent<string>) => {
    const id = e.detail;
    const result = store.deleteStep(id);
    if (!result.ok && result.reasons.length > 0) {
      this.deleteBlock = { title: '', reasons: result.reasons };
    }
  };

  private onDiffClose = (e: CustomEvent<{ confirm: boolean }>) => {
    const confirm = e.detail.confirm;
    this.diff = null;
    if (confirm) {
      const snap = store.publish();
      this.onToast(new CustomEvent('sop-toast', { detail: `已发布 v${snap.version}` }) as CustomEvent<string>);
    }
  };

  private openDiff() {
    if (!store.published) {
      // 首次发布：与空文档对比，全部为新增
      this.diff = diffDocuments(
        { title: store.draft.title, version: 0, materials: [], steps: [] },
        store.draft,
      );
    } else {
      this.diff = diffDocuments(store.published.doc, store.draft);
    }
  }

  render() {
    const doc = store.draft;
    return html`
      <header>
        <h1>实验 SOP 结构化编辑器</h1>
        <input .value=${doc.title} style="min-width:220px"
          @input=${(e: InputEvent) =>
            store.update((d) => (d.title = (e.target as HTMLInputElement).value))} />
        <span class="ver">当前版本 v${store.published?.version ?? 0}</span>
        <span class="spacer"></span>
        <button @click=${() => store.addStep(null)}>+ 顶层步骤</button>
        <button class="primary" @click=${this.openDiff}>查看结构变化并发布</button>
      </header>
      <div class="layout">
        <sop-materials-panel></sop-materials-panel>
        <div>
          ${repeat(
            doc.steps,
            (s) => s.id,
            (s, i) => html`<sop-step-node .step=${s} ordinal="${i + 1}"></sop-step-node>`,
          )}
          ${doc.steps.length === 0 ? html`<p class="muted">暂无步骤，点击「+ 顶层步骤」开始。</p>` : nothing}
        </div>
      </div>
      <sop-diff-dialog .diff=${this.diff}
        .nextVersion=${(store.published?.version ?? 0) + 1}></sop-diff-dialog>
      ${this.deleteBlock ? this.renderDeleteBlock() : nothing}
      ${this.toast ? html`<div class="toast">${this.toast}</div>` : nothing}
    `;
  }

  private renderDeleteBlock() {
    const block = this.deleteBlock!;
    return html`
      <div class="mask" @click=${() => (this.deleteBlock = null)}>
        <div class="box" @click=${(e: Event) => e.stopPropagation()}>
          <h2>无法删除该步骤</h2>
          <p class="muted">以下跳转条件仍引用该步骤（或其子步骤），请先修改这些条件：</p>
          ${block.reasons.map(
            (r) => html`
              <div class="reason">
                步骤「${r.ownerStepTitle}」的条件「${r.conditionWhen}」
                仍跳转到「${r.targetStepTitle}」
              </div>
            `,
          )}
          <div style="display:flex;justify-content:flex-end;margin-top:14px">
            <button class="primary" @click=${() => (this.deleteBlock = null)}>知道了</button>
          </div>
        </div>
      </div>
    `;
  }
}
