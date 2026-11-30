import { LitElement, html, css, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { DocDiff } from '../diff';
import { sharedStyles } from '../styles';

const KIND_LABEL: Record<string, { text: string; color: string }> = {
  added: { text: '新增', color: '#1a7f37' },
  removed: { text: '删除', color: '#c0392b' },
  moved: { text: '移动', color: '#0b6bcb' },
  modified: { text: '修改', color: '#9a6700' },
};

/** 发布前的结构变化预览对话框 */
@customElement('sop-diff-dialog')
export class DiffDialog extends LitElement {
  static styles = [
    sharedStyles,
    css`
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
        width: min(640px, 92vw);
        max-height: 80vh;
        overflow: auto;
        padding: 18px 20px;
      }
      h2 {
        margin: 0 0 4px;
        font-size: 17px;
      }
      .item {
        display: flex;
        gap: 8px;
        padding: 6px 0;
        border-bottom: 1px solid #eef2f6;
        align-items: baseline;
      }
      .tag {
        font-size: 12px;
        border-radius: 4px;
        padding: 1px 6px;
        color: #fff;
        flex-shrink: 0;
      }
      .foot {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
        margin-top: 14px;
      }
    `,
  ];

  @property({ attribute: false }) diff: DocDiff | null = null;
  @property({ type: Number }) nextVersion = 1;

  private close(confirm: boolean) {
    this.dispatchEvent(
      new CustomEvent('sop-diff-close', {
        detail: { confirm },
        bubbles: true,
        composed: true,
      }),
    );
  }

  render() {
    if (!this.diff) return nothing;
    const d = this.diff;
    return html`
      <div class="mask" @click=${() => this.close(false)}>
        <div class="box" @click=${(e: Event) => e.stopPropagation()}>
          <h2>发布前结构变化（将发布为 v${this.nextVersion}）</h2>
          <p class="muted">对比当前草稿与最近一次发布版本。</p>
          ${d.isEmpty
            ? html`<p>与已发布版本相比没有变化。</p>`
            : html`
                ${d.titleChanged
                  ? html`<div class="item"><span class="tag" style="background:#9a6700">修改</span><span>文档标题已修改</span></div>`
                  : nothing}
                ${d.changes.map((c) => {
                  const k = KIND_LABEL[c.kind];
                  return html`
                    <div class="item">
                      <span class="tag" style="background:${k.color}">${k.text}</span>
                      <span><strong>${c.title || '(未命名步骤)'}</strong>
                        <span class="muted">　${c.detail}</span></span>
                    </div>
                  `;
                })}
                ${d.materialChanges.map(
                  (m) => html`<div class="item"><span class="tag" style="background:#627d98">材料</span><span>${m}</span></div>`,
                )}
              `}
          <div class="foot">
            <button @click=${() => this.close(false)}>返回编辑</button>
            <button class="primary" ?disabled=${d.isEmpty} @click=${() => this.close(true)}>确认发布</button>
          </div>
        </div>
      </div>
    `;
  }
}
