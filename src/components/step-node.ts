import { LitElement, html, css, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { Step, Condition, createCondition, flattenSteps } from '../model';
import { store, dragState, DropPosition } from '../store';
import { sharedStyles } from '../styles';

/** 递归渲染单个步骤卡片，支持拖拽重排与跨层移动 */
@customElement('sop-step-node')
export class StepNode extends LitElement {
  static styles = [
    sharedStyles,
    css`
      .card {
        border: 1px solid #d9e2ec;
        border-radius: 8px;
        background: #fff;
        margin: 6px 0;
      }
      .card.drop-before {
        box-shadow: 0 -3px 0 #0b6bcb;
      }
      .card.drop-after {
        box-shadow: 0 3px 0 #0b6bcb;
      }
      .card.drop-into {
        outline: 2px dashed #0b6bcb;
        outline-offset: -2px;
      }
      .card.drop-invalid {
        outline: 2px dashed #c0392b;
        outline-offset: -2px;
      }
      .head {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 6px 10px;
      }
      .handle {
        cursor: grab;
        color: #9aa5b1;
        user-select: none;
      }
      .ordinal {
        color: #627d98;
        font-size: 13px;
        min-width: 34px;
      }
      .title {
        flex: 1;
        font-weight: 600;
      }
      .body {
        padding: 0 12px 10px 44px;
        display: grid;
        gap: 8px;
      }
      .row {
        display: flex;
        gap: 6px;
        align-items: center;
        flex-wrap: wrap;
      }
      .label {
        font-size: 12px;
        color: #627d98;
        min-width: 60px;
      }
      .chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        border: 1px solid #cbd2d9;
        border-radius: 999px;
        padding: 2px 8px;
        font-size: 12px;
        cursor: pointer;
      }
      .chip.on {
        background: #e3f0fc;
        border-color: #0b6bcb;
        color: #0b6bcb;
      }
      .children {
        margin-left: 28px;
        border-left: 2px solid #e4ebf2;
        padding-left: 12px;
      }
      textarea {
        width: 100%;
        min-height: 40px;
        resize: vertical;
      }
      .cond {
        display: flex;
        gap: 6px;
        align-items: center;
      }
      .cond input {
        flex: 1;
      }
      .mini {
        padding: 1px 7px;
        font-size: 12px;
      }
    `,
  ];

  @property({ attribute: false }) step!: Step;
  @property({ type: String }) ordinal = '';
  @state() private dropState: DropPosition | 'invalid' | null = null;

  private onStoreChange = () => this.requestUpdate();

  connectedCallback() {
    super.connectedCallback();
    store.addEventListener('change', this.onStoreChange);
  }

  disconnectedCallback() {
    store.removeEventListener('change', this.onStoreChange);
    super.disconnectedCallback();
  }

  private emit(name: string, detail: unknown) {
    this.dispatchEvent(
      new CustomEvent(name, { detail, bubbles: true, composed: true }),
    );
  }

  private mutate(fn: (s: Step) => void) {
    store.update((doc) => {
      const walk = (list: Step[]): boolean => {
        for (const s of list) {
          if (s.id === this.step.id) {
            fn(s);
            return true;
          }
          if (walk(s.children)) return true;
        }
        return false;
      };
      walk(doc.steps);
    });
  }

  private onDragStart(e: DragEvent) {
    e.stopPropagation();
    dragState.stepId = this.step.id;
    e.dataTransfer!.setData('application/x-sop-step', this.step.id);
    e.dataTransfer!.effectAllowed = 'move';
  }

  private onDragEnd() {
    dragState.stepId = null;
    this.dropState = null;
  }

  private onDragOver(e: DragEvent) {
    const id = e.dataTransfer?.types.includes('application/x-sop-step');
    if (!id) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = (this.shadowRoot!.querySelector('.head') as HTMLElement).getBoundingClientRect();
    const ratio = (e.clientY - rect.top) / rect.height;
    const pos: DropPosition = ratio < 0.3 ? 'before' : ratio > 0.7 ? 'after' : 'into';
    const dragId = dragState.stepId;
    const check = dragId ? store.canMove(dragId, this.step.id, pos) : { ok: false };
    this.dropState = check.ok ? pos : 'invalid';
    e.dataTransfer!.dropEffect = check.ok ? 'move' : 'none';
  }

  private onDrop(e: DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    const dragId = e.dataTransfer!.getData('application/x-sop-step');
    const pos = this.dropState;
    this.dropState = null;
    if (!dragId || pos === 'invalid' || !pos) {
      const check = dragId ? store.canMove(dragId, this.step.id, 'into') : null;
      this.emit('sop-toast', check?.reason ?? '该位置不允许放置');
      return;
    }
    const result = store.moveStep(dragId, this.step.id, pos);
    if (!result.ok) this.emit('sop-toast', result.reason ?? '移动失败');
  }

  render() {
    const s = this.step;
    const mats = store.draft.materials;
    const targets = flattenSteps(store.draft.steps).filter((f) => f.step.id !== s.id);
    const dropCls = this.dropState ? ` drop-${this.dropState}` : '';
    return html`
      <div class="card${dropCls}" @dragover=${this.onDragOver} @drop=${this.onDrop}
        @dragleave=${() => (this.dropState = null)}>
        <div class="head">
          <span class="handle" draggable="true" @dragstart=${this.onDragStart}
            @dragend=${this.onDragEnd}
            title="拖拽移动步骤">⠿</span>
          <span class="ordinal">${this.ordinal}</span>
          <input class="title" .value=${s.title}
            @input=${(e: InputEvent) => this.mutate((x) => (x.title = (e.target as HTMLInputElement).value))} />
          <button class="mini" @click=${() => this.emit('sop-add-child', s.id)}>+ 子步骤</button>
          <button class="mini danger" @click=${() => this.emit('sop-delete-step', s.id)}>删除</button>
        </div>
        <div class="body">
          <textarea placeholder="步骤描述" .value=${s.detail}
            @input=${(e: InputEvent) => this.mutate((x) => (x.detail = (e.target as HTMLTextAreaElement).value))}></textarea>
          ${this.renderCautions(s)} ${this.renderMaterials(s, mats)}
          ${this.renderConditions(s, targets)}
        </div>
      </div>
      <div class="children">
        ${repeat(
          s.children,
          (c) => c.id,
          (c, i) => html`<sop-step-node .step=${c} ordinal="${this.ordinal}.${i + 1}"></sop-step-node>`,
        )}
      </div>
    `;
  }

  private renderCautions(s: Step) {
    return html`
      <div class="row">
        <span class="label">注意事项</span>
        ${s.cautions.map(
          (c, i) => html`
            <input .value=${c} placeholder="注意事项"
              @input=${(e: InputEvent) =>
                this.mutate((x) => (x.cautions[i] = (e.target as HTMLInputElement).value))} />
            <button class="mini" @click=${() => this.mutate((x) => x.cautions.splice(i, 1))}>×</button>
          `,
        )}
        <button class="mini" @click=${() => this.mutate((x) => x.cautions.push(''))}>+ 添加</button>
      </div>
    `;
  }

  private renderMaterials(s: Step, mats: { id: string; name: string }[]) {
    if (mats.length === 0) return nothing;
    return html`
      <div class="row">
        <span class="label">材料</span>
        ${mats.map(
          (m) => html`
            <span class="chip ${s.materialIds.includes(m.id) ? 'on' : ''}"
              @click=${() =>
                this.mutate((x) => {
                  x.materialIds = x.materialIds.includes(m.id)
                    ? x.materialIds.filter((id) => id !== m.id)
                    : [...x.materialIds, m.id];
                })}>${m.name}</span>
          `,
        )}
      </div>
    `;
  }

  private renderConditions(s: Step, targets: { step: Step; ordinal: string }[]) {
    return html`
      <div class="row" style="align-items:flex-start">
        <span class="label">判定条件</span>
        <div style="display:grid;gap:4px;flex:1">
          ${s.conditions.map(
            (c) => html`
              <div class="cond">
                <span class="muted">若</span>
                <input .value=${c.when} placeholder="判定条件，如：溶液变浑浊"
                  @input=${(e: InputEvent) =>
                    this.mutateCond(c, (x) => (x.when = (e.target as HTMLInputElement).value))} />
                <span class="muted">跳转至</span>
                <select
                  @change=${(e: Event) =>
                    this.mutateCond(c, (x) => {
                      const v = (e.target as HTMLSelectElement).value;
                      x.targetStepId = v || null;
                    })}>
                  <option value="" ?selected=${c.targetStepId === null}>（未设置）</option>
                  ${targets.map(
                    (t) => html`<option value=${t.step.id} ?selected=${c.targetStepId === t.step.id}>${t.ordinal} ${t.step.title}</option>`,
                  )}
                </select>
                <button class="mini"
                  @click=${() => this.mutate((x) => (x.conditions = x.conditions.filter((y) => y.id !== c.id)))}>×</button>
              </div>
            `,
          )}
          <div><button class="mini" @click=${() => this.mutate((x) => x.conditions.push(createCondition()))}>+ 跳转条件</button></div>
        </div>
      </div>
    `;
  }

  private mutateCond(cond: Condition, fn: (c: Condition) => void) {
    this.mutate((x) => {
      const c = x.conditions.find((y) => y.id === cond.id);
      if (c) fn(c);
    });
  }
}
