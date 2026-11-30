import { LitElement, html, css } from 'lit';
import { customElement } from 'lit/decorators.js';
import { store } from '../store';
import { sharedStyles } from '../styles';

@customElement('sop-materials-panel')
export class MaterialsPanel extends LitElement {
  static styles = [
    sharedStyles,
    css`
      .panel {
        border: 1px solid #d9e2ec;
        border-radius: 8px;
        padding: 10px;
        background: #f8fafc;
      }
      h3 {
        margin: 0 0 8px;
        font-size: 14px;
      }
      .row {
        display: grid;
        grid-template-columns: 1fr 1fr 80px auto;
        gap: 6px;
        margin-bottom: 6px;
      }
    `,
  ];

  render() {
    const mats = store.draft.materials;
    return html`
      <div class="panel">
        <h3>材料清单</h3>
        ${mats.map(
          (m) => html`
            <div class="row">
              <input .value=${m.name} placeholder="名称"
                @input=${(e: InputEvent) => this.set(m.id, 'name', e)} />
              <input .value=${m.spec} placeholder="规格"
                @input=${(e: InputEvent) => this.set(m.id, 'spec', e)} />
              <input .value=${m.amount} placeholder="用量"
                @input=${(e: InputEvent) => this.set(m.id, 'amount', e)} />
              <button class="mini danger" @click=${() => store.removeMaterial(m.id)}>×</button>
            </div>
          `,
        )}
        <button @click=${() => store.addMaterial()}>+ 添加材料</button>
      </div>
    `;
  }

  private set(id: string, key: 'name' | 'spec' | 'amount', e: InputEvent) {
    const v = (e.target as HTMLInputElement).value;
    store.update((doc) => {
      const m = doc.materials.find((x) => x.id === id);
      if (m) m[key] = v;
    });
  }
}
