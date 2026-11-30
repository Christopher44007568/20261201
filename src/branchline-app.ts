import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { icon } from './icons';
import { loadState, saveState } from './store';
import type {
  Chapter,
  ConditionalBlock,
  ContentBlock,
  ManualModel,
  ManualState,
  ViewMode,
} from './types';
import { downloadHtml, manualHtml, uid } from './utils';
import './components/app-sidebar';
import './components/chapter-canvas';
import './components/preview-panel';
import './components/condition-dialog';
import './components/model-manager';

type ToastState = {
  message: string;
  tone: 'success' | 'warning';
  actionLabel?: string;
};

@customElement('branchline-app')
export class BranchlineApp extends LitElement {
  @state() private data: ManualState = loadState();
  @state() private activeChapterId = this.data.chapters[0]?.id ?? '';
  @state() private selectedBlockId = '';
  @state() private previewModelId = this.data.models[1]?.id ?? this.data.models[0]?.id ?? '';
  @state() private viewMode: ViewMode = 'preview';
  @state() private compareLeft = this.data.models[0]?.id ?? '';
  @state() private compareRight = this.data.models[1]?.id ?? '';
  @state() private conditionDialogOpen = false;
  @state() private editingConditionId: string | null = null;
  @state() private modelsOpen = false;
  @state() private savedLabel = '已保存至本机';
  @state() private toast: ToastState | null = null;

  private toastTimer?: number;
  private toastAction: (() => void) | null = null;

  protected createRenderRoot() {
    return this;
  }

  connectedCallback() {
    super.connectedCallback();
    window.addEventListener('keydown', this.handleKeydown);
  }

  disconnectedCallback() {
    window.removeEventListener('keydown', this.handleKeydown);
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    super.disconnectedCallback();
  }

  private handleKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      this.conditionDialogOpen = false;
      this.modelsOpen = false;
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      saveState(this.data);
      this.savedLabel = '刚刚保存';
      this.showToast('文档已保存至此浏览器');
    }
  };

  private showToast(
    message: string,
    tone: 'success' | 'warning' = 'success',
    actionLabel?: string,
    action?: () => void,
  ) {
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toast = { message, tone, actionLabel };
    this.toastAction = action ?? null;
    this.toastTimer = window.setTimeout(() => {
      this.toast = null;
      this.toastAction = null;
    }, 5200);
  }

  private commit(next: ManualState, options: { toast?: string } = {}) {
    this.data = next;
    saveState(next);
    this.savedLabel = '刚刚保存';
    if (options.toast) this.showToast(options.toast);
  }

  private get activeChapter(): Chapter | undefined {
    return this.data.chapters.find(
      (chapter) => chapter.id === this.activeChapterId,
    );
  }

  private get editingCondition(): ConditionalBlock | null {
    if (!this.editingConditionId) return null;
    for (const chapter of this.data.chapters) {
      const found = chapter.blocks.find(
        (block): block is ConditionalBlock =>
          block.type === 'condition' && block.id === this.editingConditionId,
      );
      if (found) return found;
    }
    return null;
  }

  private selectChapter(id: string) {
    this.activeChapterId = id;
    this.selectedBlockId = '';
  }

  private selectModel(id: string) {
    this.previewModelId = id;
    this.viewMode = 'preview';
  }

  private updateChapter(patch: Partial<Chapter>) {
    const next = {
      ...this.data,
      chapters: this.data.chapters.map((chapter) =>
        chapter.id === this.activeChapterId ? { ...chapter, ...patch } : chapter,
      ),
    };
    this.commit(next);
  }

  private updateBlock(blockId: string, patch: Partial<ContentBlock>) {
    const next = {
      ...this.data,
      chapters: this.data.chapters.map((chapter) =>
        chapter.id === this.activeChapterId
          ? {
              ...chapter,
              blocks: chapter.blocks.map((block) =>
                block.id === blockId
                  ? ({ ...block, ...patch } as ContentBlock)
                  : block,
              ),
            }
          : chapter,
      ),
    };
    this.commit(next);
  }

  private deleteBlock(blockId: string) {
    const before = structuredClone(this.data);
    const next = {
      ...this.data,
      chapters: this.data.chapters.map((chapter) =>
        chapter.id === this.activeChapterId
          ? {
              ...chapter,
              blocks: chapter.blocks.filter((block) => block.id !== blockId),
            }
          : chapter,
      ),
    };
    this.selectedBlockId = '';
    this.commit(next);
    this.showToast('内容区块已删除', 'warning', '撤销', () => {
      this.data = before;
      saveState(before);
    });
  }

  private addBlock(type: 'paragraph' | 'steps' | 'callout') {
    if (!this.activeChapter) return;
    let block: ContentBlock;
    if (type === 'paragraph') {
      block = {
        id: uid('paragraph'),
        type,
        body: '在此填写基础章节内容。该内容会自动出现在所有型号的展开手册中。',
      };
    } else if (type === 'steps') {
      block = {
        id: uid('steps'),
        type,
        title: '新的操作步骤',
        body: '简要说明这一组操作的目标。',
        items: ['完成第一个操作。', '确认设备状态。'],
      };
    } else {
      block = {
        id: uid('callout'),
        type,
        title: '注意事项',
        body: '在此填写对所有型号都适用的提示。',
        tone: 'note',
      };
    }
    const next = {
      ...this.data,
      chapters: this.data.chapters.map((chapter) =>
        chapter.id === this.activeChapterId
          ? { ...chapter, blocks: [...chapter.blocks, block] }
          : chapter,
      ),
    };
    this.selectedBlockId = block.id;
    this.commit(next);
  }

  private addChapter() {
    const chapter: Chapter = {
      id: uid('chapter'),
      title: '新章节',
      summary: '填写本章节的内容摘要。',
      blocks: [
        {
          id: uid('paragraph'),
          type: 'paragraph',
          body: '在此编写基础章节内容，它会复用到所有型号分支。',
        },
      ],
    };
    this.activeChapterId = chapter.id;
    this.selectedBlockId = chapter.blocks[0].id;
    this.commit(
      { ...this.data, chapters: [...this.data.chapters, chapter] },
      { toast: '已新增基础章节' },
    );
  }

  private openConditionDialog(conditionId?: string) {
    if (!this.data.models.length) {
      this.modelsOpen = true;
      this.showToast('请先添加一个型号，再创建条件片段', 'warning');
      return;
    }
    this.editingConditionId = conditionId ?? null;
    this.conditionDialogOpen = true;
  }

  private saveCondition(detail: {
    id?: string;
    title: string;
    body: string;
    models: string[];
  }) {
    if (!this.activeChapter) return;
    let savedId = detail.id ?? '';
    const chapters = this.data.chapters.map((chapter) => {
      if (chapter.id !== this.activeChapterId) return chapter;
      if (detail.id) {
        return {
          ...chapter,
          blocks: chapter.blocks.map((block) =>
            block.id === detail.id
              ? { ...block, ...detail, type: 'condition' as const }
              : block,
          ),
        };
      }
      const block: ConditionalBlock = {
        id: uid('condition'),
        type: 'condition',
        title: detail.title,
        body: detail.body,
        models: detail.models,
      };
      savedId = block.id;
      return { ...chapter, blocks: [...chapter.blocks, block] };
    });
    this.conditionDialogOpen = false;
    this.editingConditionId = null;
    this.selectedBlockId = savedId;
    this.commit(
      { ...this.data, chapters },
      { toast: detail.id ? '条件规则已更新' : '条件片段已插入' },
    );
  }

  private removeModel(id: string) {
    const removed = this.data.models.find((model) => model.id === id);
    if (!removed) return;
    const before = structuredClone(this.data);
    const models = this.data.models.filter((model) => model.id !== id);
    const fallback = models[0]?.id ?? '';
    this.data = { ...this.data, models };
    if (this.previewModelId === id) this.previewModelId = fallback;
    if (this.compareLeft === id) this.compareLeft = fallback;
    if (this.compareRight === id) {
      this.compareRight = models.find((model) => model.id !== this.compareLeft)?.id ?? fallback;
    }
    saveState(this.data);
    this.savedLabel = '刚刚保存';
    this.showToast(
      `已移除 ${removed.shortName}，相关条件片段已标记为不可达`,
      'warning',
      '撤销',
      () => {
        this.data = before;
        this.previewModelId = id;
        this.compareLeft = before.models[0]?.id ?? '';
        this.compareRight = before.models[1]?.id ?? '';
        saveState(before);
        this.showToast('型号已恢复');
      },
    );
  }

  private addModel(detail: Omit<ManualModel, 'id'>) {
    const model: ManualModel = { ...detail, id: uid('model') };
    this.previewModelId = model.id;
    this.commit(
      { ...this.data, models: [...this.data.models, model] },
      { toast: `已添加 ${model.name}，基础章节已自动继承` },
    );
  }

  private openIssues() {
    for (const chapter of this.data.chapters) {
      const found = chapter.blocks.find(
        (block): block is ConditionalBlock =>
          block.type === 'condition' &&
          block.models.every(
            (id) => !this.data.models.some((model) => model.id === id),
          ),
      );
      if (found) {
        this.activeChapterId = chapter.id;
        this.selectedBlockId = found.id;
        this.viewMode = 'preview';
        this.modelsOpen = false;
        this.showToast('已定位到不可达片段，可重新指定目标型号', 'warning');
        return;
      }
    }
    this.showToast('没有检测到不可达片段');
  }

  private exportManual() {
    const model =
      this.data.models.find((item) => item.id === this.previewModelId) ??
      this.data.models[0];
    if (!model) {
      this.showToast('没有可导出的型号分支', 'warning');
      return;
    }
    downloadHtml(
      `${this.data.meta.title} - ${model.name}`,
      manualHtml(this.data, model.id),
      `${model.code.toLowerCase()}-manual.html`,
    );
    this.showToast(`已导出 ${model.name} 展开手册`);
  }

  private renderTopbar() {
    return html`
      <header class="topbar">
        <div class="brand">
          <span class="brand-mark">${icon('branch', 18, 1.8)}</span>
          <span class="brand-name">Branchline</span>
          <span class="brand-suffix">MANUAL OPS</span>
        </div>
        <nav class="topnav" aria-label="主导航">
          <button class="active">手册编辑器</button>
          <button @click=${() => this.showToast('内容资产视图不在本次演示范围')}>内容资产</button>
          <button @click=${() => this.showToast('发布记录仅保存在本机')}>发布记录</button>
        </nav>
        <span class="topbar-spacer"></span>
        <span class="local-pill"><span class="status-dot"></span> 仅本地运行</span>
        <button
          class="top-icon"
          title="本地数据说明"
          @click=${() => this.showToast('编辑内容保存在 localStorage，不连接任何后端或云服务')}
        >
          ${icon('lock', 15)}
        </button>
        <button class="top-icon" title="通知" @click=${() => this.showToast('没有新的本地通知')}>
          ${icon('bell', 15)}
        </button>
        <span class="avatar" title="本地编辑者">LM</span>
      </header>
    `;
  }

  private renderWorkspaceHead() {
    return html`
      <header class="workspace-head">
        <div class="workspace-title-wrap">
          <div class="crumbs">
            <span>工作区</span><span>/</span><span>AeroSense 系列</span><span>/</span
            ><span>用户手册</span>
          </div>
          <div class="workspace-title-line">
            <span class="branch-icon">${icon('branch', 14)}</span>
            <h1 class="workspace-title">${this.data.meta.title}</h1>
            <span class="title-chip">LOCAL DRAFT</span>
            <span class="title-chip">${this.data.meta.version}</span>
          </div>
          <div class="save-state">
            ${icon('checkCircle', 12)} ${this.savedLabel} ·
            ${this.data.models.length} 个型号分支
          </div>
        </div>
        <div class="head-actions">
          <button class="btn" @click=${() => (this.viewMode = 'compare')}>
            ${icon('compare', 13)} 对比型号
          </button>
          <button class="btn primary" @click=${this.exportManual}>
            ${icon('download', 13)} 导出展开手册
          </button>
        </div>
      </header>
    `;
  }

  private renderToast() {
    if (!this.toast) return null;
    return html`
      <div class="toast ${this.toast.tone}">
        <span class="toast-icon">
          ${icon(this.toast.tone === 'warning' ? 'warning' : 'check', 11, 2.2)}
        </span>
        <span>${this.toast.message}</span>
        ${this.toast.actionLabel
          ? html`
              <button
                class="toast-action"
                @click=${() => {
                  this.toastAction?.();
                  this.toast = null;
                  this.toastAction = null;
                }}
              >
                ${this.toast.actionLabel}
              </button>
            `
          : ''}
        <button
          class="toast-close"
          aria-label="关闭提示"
          @click=${() => (this.toast = null)}
        >
          ${icon('close', 12)}
        </button>
      </div>
    `;
  }

  render() {
    const activeIndex = Math.max(
      0,
      this.data.chapters.findIndex(
        (chapter) => chapter.id === this.activeChapterId,
      ),
    );
    return html`
      <div class="app-shell">
        ${this.renderTopbar()} ${this.renderWorkspaceHead()}
        <main class="workspace">
          <app-sidebar
            .state=${this.data}
            .activeChapterId=${this.activeChapterId}
            .activeModelId=${this.previewModelId}
            @select-chapter=${(event: CustomEvent<string>) =>
              this.selectChapter(event.detail)}
            @select-model=${(event: CustomEvent<string>) =>
              this.selectModel(event.detail)}
            @add-chapter=${this.addChapter}
            @manage-models=${() => (this.modelsOpen = true)}
            @open-issues=${this.openIssues}
            @show-local-info=${() =>
              this.showToast('编辑内容、型号与条件规则仅保存在此浏览器')}
          ></app-sidebar>

          <chapter-canvas
            .chapter=${this.activeChapter}
            .chapterIndex=${activeIndex}
            .models=${this.data.models}
            .selectedBlockId=${this.selectedBlockId}
            @select-block=${(event: CustomEvent<string>) =>
              (this.selectedBlockId = event.detail)}
            @update-chapter=${(event: CustomEvent<Partial<Chapter>>) =>
              this.updateChapter(event.detail)}
            @update-block=${(event: CustomEvent<{
              blockId: string;
              patch: Partial<ContentBlock>;
            }>) => this.updateBlock(event.detail.blockId, event.detail.patch)}
            @delete-block=${(event: CustomEvent<string>) =>
              this.deleteBlock(event.detail)}
            @add-block=${(event: CustomEvent<'paragraph' | 'steps' | 'callout'>) =>
              this.addBlock(event.detail)}
            @add-condition=${() => this.openConditionDialog()}
            @edit-condition=${(event: CustomEvent<string>) =>
              this.openConditionDialog(event.detail)}
          ></chapter-canvas>

          <preview-panel
            .state=${this.data}
            .modelId=${this.previewModelId}
            .mode=${this.viewMode}
            .compareLeft=${this.compareLeft}
            .compareRight=${this.compareRight}
            @change-model=${(event: CustomEvent<string>) =>
              (this.previewModelId = event.detail)}
            @change-mode=${(event: CustomEvent<ViewMode>) =>
              (this.viewMode = event.detail)}
            @change-compare=${(event: CustomEvent<{ side: string; id: string }>) => {
              const { side, id } = event.detail;
              if (side === 'left') {
                if (id === this.compareRight) this.compareRight = this.compareLeft;
                this.compareLeft = id;
              } else {
                if (id === this.compareLeft) this.compareLeft = this.compareRight;
                this.compareRight = id;
              }
            }}
            @open-issues=${this.openIssues}
            @manage-models=${() => (this.modelsOpen = true)}
            @export-manual=${this.exportManual}
          ></preview-panel>
        </main>

        <condition-dialog
          .open=${this.conditionDialogOpen}
          .models=${this.data.models}
          .condition=${this.editingCondition}
          .chapterTitle=${this.activeChapter?.title ?? ''}
          .defaultModelId=${this.previewModelId}
          @close-condition=${() => (this.conditionDialogOpen = false)}
          @save-condition=${(event: CustomEvent<{
            id?: string;
            title: string;
            body: string;
            models: string[];
          }>) => this.saveCondition(event.detail)}
        ></condition-dialog>

        <model-manager
          .open=${this.modelsOpen}
          .state=${this.data}
          @close-models=${() => (this.modelsOpen = false)}
          @remove-model=${(event: CustomEvent<string>) =>
            this.removeModel(event.detail)}
          @add-model=${(event: CustomEvent<Omit<ManualModel, 'id'>>) =>
            this.addModel(event.detail)}
        ></model-manager>

        ${this.renderToast()}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'branchline-app': BranchlineApp;
  }
}
