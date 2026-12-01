import { LitElement, css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { StoreController } from '../state/lit-controller.js';
import { generateLargeInputs, generateSampleInputs } from '../core/sample.js';

type SourceKind = 'chapters' | 'paragraphs' | 'files';

const KIND_LABELS: Record<SourceKind, string> = {
  chapters: '章节 JSON',
  paragraphs: '段落索引',
  files: '文件清单',
};

const KIND_HINTS: Record<SourceKind, string> = {
  chapters: 'id / title / parentId / order',
  paragraphs: 'id / chapterId / fileId / hash / text / spans',
  files: 'id / path / size / hash',
};

@customElement('source-panel')
export class SourcePanel extends LitElement {
  static override styles = css`
    :host {
      display: block;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
    }
    .card {
      border: 1px dashed var(--border);
      border-radius: 10px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      background: var(--bg);
    }
    .card.loaded {
      border-style: solid;
      border-color: var(--accent);
    }
    h3 {
      margin: 0;
      font-size: 14px;
    }
    .hint {
      font-size: 12px;
      color: var(--muted);
      word-break: break-all;
    }
    .filename {
      font-size: 12px;
      word-break: break-all;
    }
    .actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-top: 14px;
      align-items: center;
    }
    input[type='file'] {
      display: none;
    }
    label.upload {
      display: inline-block;
      border: 1px solid var(--accent);
      color: var(--accent);
      border-radius: 6px;
      padding: 6px 12px;
      cursor: pointer;
      font-size: 13px;
    }
    label.upload:hover {
      background: var(--accent-soft);
    }
    @media (max-width: 900px) {
      .grid {
        grid-template-columns: 1fr;
      }
    }
  `;

  private store = new StoreController(this);
  @state() private busy: SourceKind | null = null;

  private async onFileChange(kind: SourceKind, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.busy = kind;
    try {
      await this.store.state.loadSource(kind, file);
    } finally {
      this.busy = null;
      input.value = '';
    }
  }

  private renderCard(kind: SourceKind) {
    const source = this.store.state.sources[kind];
    return html`
      <div class="card ${source.file ? 'loaded' : ''}">
        <h3>${KIND_LABELS[kind]}</h3>
        <div class="hint">字段：${KIND_HINTS[kind]}</div>
        ${source.file
          ? html`
              <div class="filename">
                已加载：<strong>${source.file.name}</strong>
                <div class="hint">${source.file.size.toLocaleString()} 字节</div>
              </div>
            `
          : html`<div class="hint">尚未加载文件</div>`}
        <div>
          <label class="upload">
            ${this.busy === kind ? '读取中…' : '选择 JSON 文件'}
            <input type="file" accept=".json,application/json" @change=${(event: Event) => this.onFileChange(kind, event)} />
          </label>
        </div>
        ${source.file
          ? html`<button class="danger" @click=${() => this.store.state.clearSource(kind)}>移除</button>`
          : null}
      </div>
    `;
  }

  override render() {
    const state = this.store.state;
    const hasAnySource =
      state.sources.chapters.file || state.sources.paragraphs.file || state.sources.files.file;
    return html`
      <div class="grid">
        ${this.renderCard('chapters')}
        ${this.renderCard('paragraphs')}
        ${this.renderCard('files')}
      </div>
      <div class="actions">
        <button class="primary" ?disabled=${!hasAnySource} @click=${() => state.runRebuild()}>
          重建分段树
        </button>
        <button @click=${() => state.loadDirect(generateSampleInputs())}>载入内置示例</button>
        <button @click=${() => state.loadDirect(generateLargeInputs(100_000))}>
          生成 10 万段压力数据
        </button>
        <button class="danger" ?disabled=${!hasAnySource} @click=${() => state.clearAll()}>
          清空全部输入
        </button>
      </div>
    `;
  }
}
