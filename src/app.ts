import { LitElement, html, type TemplateResult } from "lit";
import { createSampleFiles, DEFAULT_RULE } from "./demo";
import {
  createPreviews,
  ruleLabel,
} from "./engine";
import { icon } from "./icons";
import { appStyles } from "./styles";
import type {
  FilePreview,
  ReplacementRule,
  TextFile,
  ZipEntry,
} from "./types";
import { createZipBlob, downloadBlob, sanitizeZipPath } from "./zip";

const RULE_STORAGE_KEY = "swapfile:last-rule";

function isReplacementRule(value: unknown): value is ReplacementRule {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<ReplacementRule>;
  return (
    (candidate.mode === "literal" || candidate.mode === "regex") &&
    typeof candidate.find === "string" &&
    typeof candidate.replace === "string" &&
    typeof candidate.caseSensitive === "boolean" &&
    typeof candidate.multiline === "boolean" &&
    typeof candidate.dotAll === "boolean" &&
    typeof candidate.contextEnabled === "boolean" &&
    typeof candidate.contextBefore === "string" &&
    typeof candidate.contextAfter === "string"
  );
}

export class ReplaceStudio extends LitElement {
  static styles = appStyles;

  files: TextFile[] = createSampleFiles();
  rule: ReplacementRule = { ...DEFAULT_RULE };
  previews: FilePreview[] = createPreviews(this.files, this.rule);
  selected: Record<string, boolean> = {};
  collapsed: Record<string, boolean> = {};
  dragging = false;
  toast = "";
  toastTone: "success" | "error" | "neutral" = "neutral";
  outputName = "replaced-files";
  private toastTimer?: ReturnType<typeof setTimeout>;

  connectedCallback(): void {
    super.connectedCallback();
    try {
      const stored = localStorage.getItem(RULE_STORAGE_KEY);
      if (stored) {
        const parsed: unknown = JSON.parse(stored);
        if (isReplacementRule(parsed)) {
          this.rule = parsed;
          this.previews = createPreviews(this.files, this.rule);
        }
      }
    } catch {
      localStorage.removeItem(RULE_STORAGE_KEY);
    }
  }

  private refresh(options: { resetSelection?: boolean } = {}): void {
    this.previews = createPreviews(this.files, this.rule);
    if (options.resetSelection) {
      this.selected = {};
    }
    this.requestUpdate();
  }

  private patchRule(patch: Partial<ReplacementRule>): void {
    this.rule = { ...this.rule, ...patch };
    localStorage.setItem(RULE_STORAGE_KEY, JSON.stringify(this.rule));
    this.refresh({ resetSelection: true });
  }

  private inputValue(event: Event): string {
    return (event.currentTarget as HTMLInputElement).value;
  }

  private onFindInput(event: Event): void {
    this.patchRule({ find: this.inputValue(event) });
  }

  private onReplaceInput(event: Event): void {
    this.patchRule({ replace: this.inputValue(event) });
  }

  private onOutputNameInput(event: Event): void {
    this.outputName = this.inputValue(event);
  }

  private toggleFlag(
    key: "caseSensitive" | "multiline" | "dotAll" | "contextEnabled",
  ): void {
    this.patchRule({ [key]: !this.rule[key] });
  }

  private setMode(mode: ReplacementRule["mode"]): void {
    if (mode !== this.rule.mode) this.patchRule({ mode });
  }

  private openFilePicker(): void {
    const input = this.renderRoot.querySelector<HTMLInputElement>("#file-input");
    input?.click();
  }

  private async onFileInput(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    if (input.files) await this.ingestFiles(Array.from(input.files));
    input.value = "";
  }

  private uniquePath(path: string, used: Set<string>): string {
    if (!used.has(path)) return path;
    const slash = path.lastIndexOf("/");
    const folder = slash >= 0 ? path.slice(0, slash + 1) : "";
    const name = slash >= 0 ? path.slice(slash + 1) : path;
    const dot = name.lastIndexOf(".");
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const extension = dot > 0 ? name.slice(dot) : "";
    let copy = 2;
    while (used.has(`${folder}${stem} (${copy})${extension}`)) copy += 1;
    return `${folder}${stem} (${copy})${extension}`;
  }

  private async ingestFiles(incoming: File[]): Promise<void> {
    const additions: TextFile[] = [];
    let skipped = 0;
    const usedPaths = new Set(this.files.map((file) => file.path));

    for (const file of incoming) {
      if (file.size > 8 * 1024 * 1024) {
        skipped += 1;
        continue;
      }
      try {
        const content = await file.text();
        if (content.includes("\u0000")) {
          skipped += 1;
          continue;
        }
        const relative =
          "webkitRelativePath" in file && file.webkitRelativePath
            ? file.webkitRelativePath
            : file.name;
        const path = this.uniquePath(relative, usedPaths);
        usedPaths.add(path);
        additions.push({
          id: crypto.randomUUID(),
          name: file.name,
          path,
          content,
          size: file.size,
          source: "upload",
          appliedRules: [],
        });
      } catch {
        skipped += 1;
      }
    }

    if (additions.length > 0) {
      this.files = [...this.files, ...additions];
      this.refresh({ resetSelection: true });
      this.showToast(
        `已加入 ${additions.length} 个文本文件${skipped ? `，跳过 ${skipped} 个` : ""}`,
        "success",
      );
    } else if (skipped > 0) {
      this.showToast("没有可读取的文本文件", "error");
    }
  }

  private onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging = false;
    this.requestUpdate();
    if (event.dataTransfer?.files) {
      void this.ingestFiles(Array.from(event.dataTransfer.files));
    }
  }

  private onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (!this.dragging) {
      this.dragging = true;
      this.requestUpdate();
    }
  }

  private removeFile(id: string): void {
    this.files = this.files.filter((file) => file.id !== id);
    this.refresh({ resetSelection: true });
    this.showToast("文件已移除", "neutral");
  }

  private clearFiles(): void {
    if (!this.files.length) return;
    if (!window.confirm("移除当前所有文件？已有下载包不会受到影响。")) return;
    this.files = [];
    this.refresh({ resetSelection: true });
  }

  private loadSamples(): void {
    this.files = createSampleFiles();
    this.refresh({ resetSelection: true });
    this.showToast("示例文件已载入", "neutral");
  }

  private showToast(
    message: string,
    tone: "success" | "error" | "neutral",
  ): void {
    this.toast = message;
    this.toastTone = tone;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toast = "";
      this.requestUpdate();
    }, 4200);
    this.requestUpdate();
  }

  private changedPreviews(): FilePreview[] {
    return this.previews.filter(
      (preview) => preview.matches.length > 0 && !preview.error,
    );
  }

  private isSelected(id: string): boolean {
    return this.selected[id] ?? true;
  }

  private toggleSelection(id: string): void {
    this.selected = { ...this.selected, [id]: !this.isSelected(id) };
    this.requestUpdate();
  }

  private toggleAll(): void {
    const changed = this.changedPreviews();
    const allSelected = changed.every((preview) =>
      this.isSelected(preview.file.id),
    );
    const next = { ...this.selected };
    for (const preview of changed) {
      next[preview.file.id] = !allSelected;
    }
    this.selected = next;
    this.requestUpdate();
  }

  private toggleCollapsed(id: string): void {
    this.collapsed = {
      ...this.collapsed,
      [id]: !(this.collapsed[id] ?? false),
    };
    this.requestUpdate();
  }

  private selectedPreviews(): FilePreview[] {
    return this.changedPreviews().filter((preview) =>
      this.isSelected(preview.file.id),
    );
  }

  private executeSelected(): void {
    const confirmed = this.selectedPreviews();
    if (!confirmed.length || this.previews.some((preview) => preview.error)) {
      return;
    }

    const entries: ZipEntry[] = confirmed.map((preview) => ({
      path: sanitizeZipPath(preview.file.path),
      content: preview.contentAfter,
    }));
    const zip = createZipBlob(entries);
    const name = this.outputName.trim() || "replaced-files";
    downloadBlob(zip, `${name.replace(/\.zip$/i, "")}.zip`);

    const confirmedById = new Map(
      confirmed.map((preview) => [preview.file.id, preview]),
    );
    const now = Date.now();
    this.files = this.files.map((file) => {
      const preview = confirmedById.get(file.id);
      if (!preview) return file;
      return {
        ...file,
        content: preview.contentAfter,
        size: new Blob([preview.contentAfter]).size,
        appliedRules: [
          ...file.appliedRules.filter(
            (entry) => entry.fingerprint !== preview.fingerprint,
          ),
          {
            fingerprint: preview.fingerprint,
            afterContent: preview.contentAfter,
            label: ruleLabel(this.rule),
            appliedAt: now,
          },
        ].slice(-20),
      };
    });
    this.selected = {};
    this.refresh();
    this.showToast(
      `已确认 ${confirmed.length} 个文件 · 下载包只包含本次变更`,
      "success",
    );
  }

  private allChangedSelected(): boolean {
    const changed = this.changedPreviews();
    return (
      changed.length > 0 &&
      changed.every((preview) => this.isSelected(preview.file.id))
    );
  }

  private totalMatches(): number {
    return this.changedPreviews().reduce(
      (total, preview) => total + preview.matches.length,
      0,
    );
  }

  private selectedMatchCount(): number {
    return this.selectedPreviews().reduce(
      (total, preview) => total + preview.matches.length,
      0,
    );
  }

  private formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }

  private fileKind(path: string): string {
    const dot = path.lastIndexOf(".");
    if (dot < 0) return "TXT";
    return path.slice(dot + 1).toUpperCase().slice(0, 4);
  }

  private matchCountFor(fileId: string): number {
    return (
      this.previews.find((preview) => preview.file.id === fileId)?.matches
        .length ?? 0
    );
  }

  private ruleError(): string {
    return this.previews.find((preview) => preview.error)?.error ?? "";
  }

  private visiblePreviews(): FilePreview[] {
    if (this.ruleError()) return [];
    return this.previews.filter(
      (preview) => preview.matches.length > 0 || preview.applied || preview.error,
    );
  }

  private renderFileList(): TemplateResult {
    return html`
      <section class="panel source-panel" aria-labelledby="files-heading">
        <div class="panel-heading">
          <div>
            <span class="section-index">01</span>
            <h2 id="files-heading">文件</h2>
          </div>
          <span class="count-badge">${this.files.length}</span>
        </div>
        <button class="upload-zone ${this.dragging ? "is-dragging" : ""}"
          @click=${this.openFilePicker}
          @dragenter=${this.onDragOver}
          @dragover=${this.onDragOver}
          @dragleave=${() => {
            this.dragging = false;
            this.requestUpdate();
          }}
          @drop=${this.onDrop}
        >
          <span class="upload-icon">${icon("upload", 20)}</span>
          <span><strong>添加文件</strong><small>拖入或点击选择 · 可多选</small></span>
        </button>
        <input
          id="file-input"
          class="sr-only"
          type="file"
          multiple
          accept="text/*,.md,.markdown,.json,.csv,.tsv,.xml,.yaml,.yml,.log,.ini,.env,.ts,.tsx,.js,.jsx,.css,.html,.svg"
          @change=${this.onFileInput}
        />
        <div class="file-list">
          ${this.files.length
            ? this.files.map((file) => {
                const count = this.matchCountFor(file.id);
                const selected =
                  this.isSelected(file.id) && count > 0 && !this.ruleError();
                return html`
                  <div class="file-row ${selected ? "is-selected" : ""}">
                    <button
                      class="file-row-main"
                      title=${count > 0 ? "点击切换是否纳入本次替换" : file.path}
                      @click=${() => count > 0 && this.toggleSelection(file.id)}
                    >
                      <span class="file-kind">${this.fileKind(file.path)}</span>
                      <span class="file-row-copy">
                        <span class="file-name">${file.name}</span>
                        <span class="file-path">${file.path}</span>
                      </span>
                      ${count > 0
                        ? html`<span class="match-count">${count}</span>`
                        : html`<span class="match-count is-zero">—</span>`}
                    </button>
                    <button
                      class="icon-button file-remove"
                      title="移除文件"
                      aria-label="移除 ${file.name}"
                      @click=${() => this.removeFile(file.id)}
                    >${icon("close", 15)}</button>
                  </div>
                `;
              })
            : html`<div class="list-empty">还没有文件<br />添加文本文件开始</div>`}
        </div>
        <div class="source-foot">
          <span>${icon("lock", 14)} 文件不会离开浏览器</span>
          <button class="text-button" @click=${this.clearFiles}>清空</button>
        </div>
      </section>
    `;
  }

  private renderRulePanel(): TemplateResult {
    return html`
      <section class="panel rule-panel" aria-labelledby="rule-heading">
        <div class="panel-heading">
          <div>
            <span class="section-index">02</span>
            <h2 id="rule-heading">替换规则</h2>
          </div>
          <div class="mode-switch" role="group" aria-label="规则类型">
            <button
              class=${this.rule.mode === "literal" ? "is-active" : ""}
              @click=${() => this.setMode("literal")}
            >${icon("text", 15)} 普通文本</button>
            <button
              class=${this.rule.mode === "regex" ? "is-active" : ""}
              @click=${() => this.setMode("regex")}
            >${icon("code", 15)} 正则</button>
          </div>
        </div>

        <div class="rule-inputs">
          <label class="field">
            <span class="field-label">
              ${this.rule.mode === "regex" ? "匹配模式" : "查找"}
              ${this.rule.mode === "regex"
                ? html`<em>捕获组可用 $1</em>`
                : ""}
            </span>
            <input
              class="rule-input mono"
              .value=${this.rule.find}
              placeholder=${this.rule.mode === "regex"
                ? "例如：晨光(计划)?"
                : "输入要替换的文本"}
              spellcheck="false"
              @input=${this.onFindInput}
            />
          </label>
          <span class="rule-arrow" aria-hidden="true">${icon("arrow", 18)}</span>
          <label class="field">
            <span class="field-label">
              替换为
              ${this.rule.mode === "regex"
                ? html`<em>可用 $&、$1、$&lt;name&gt;</em>`
                : ""}
            </span>
            <input
              class="rule-input mono"
              .value=${this.rule.replace}
              placeholder=${this.rule.mode === "regex"
                ? "例如：远山$1"
                : "留空则删除匹配内容"}
              spellcheck="false"
              @input=${this.onReplaceInput}
            />
          </label>
        </div>

        <div class="rule-options">
          <label class="check-option">
            <input
              type="checkbox"
              .checked=${this.rule.caseSensitive}
              @change=${() => this.toggleFlag("caseSensitive")}
            />
            <span class="fake-check">${icon("check", 12)}</span>
            区分大小写
          </label>
          ${this.rule.mode === "regex"
            ? html`
                <label class="check-option">
                  <input
                    type="checkbox"
                    .checked=${this.rule.multiline}
                    @change=${() => this.toggleFlag("multiline")}
                  />
                  <span class="fake-check">${icon("check", 12)}</span>
                  多行 ^ $
                </label>
                <label class="check-option">
                  <input
                    type="checkbox"
                    .checked=${this.rule.dotAll}
                    @change=${() => this.toggleFlag("dotAll")}
                  />
                  <span class="fake-check">${icon("check", 12)}</span>
                  跨行匹配
                </label>
              `
            : ""}
          <label class="check-option context-toggle">
            <input
              type="checkbox"
              .checked=${this.rule.contextEnabled}
              @change=${() => this.toggleFlag("contextEnabled")}
            />
            <span class="fake-check">${icon("check", 12)}</span>
            上下文限定
          </label>
        </div>

        ${this.rule.contextEnabled
          ? html`
              <div class="context-fields">
                <label class="field">
                  <span class="field-label">前置上下文 <em>紧邻匹配之前</em></span>
                  <input
                    class="rule-input mono"
                    .value=${this.rule.contextBefore}
                    placeholder="例如：计划："
                    spellcheck="false"
                    @input=${(event: Event) =>
                      this.patchRule({ contextBefore: this.inputValue(event) })}
                  />
                </label>
                <label class="field">
                  <span class="field-label">后置上下文 <em>紧邻匹配之后</em></span>
                  <input
                    class="rule-input mono"
                    .value=${this.rule.contextAfter}
                    placeholder="例如：。"
                    spellcheck="false"
                    @input=${(event: Event) =>
                      this.patchRule({ contextAfter: this.inputValue(event) })}
                  />
                </label>
              </div>
            `
          : ""}

        ${this.ruleError()
          ? html`<div class="rule-error">${icon("warning", 16)} ${this.ruleError()}</div>`
          : html`
              <div class="rule-footnote">
                <span>${icon("spark", 14)} 规则自动保存在本机</span>
                <span>
                  ${this.totalMatches()} 处匹配 ·
                  ${this.changedPreviews().length} 个文件
                </span>
              </div>
            `}
      </section>
    `;
  }

  private renderMatch(preview: FilePreview, matchIndex: number): TemplateResult {
    const match = preview.matches[matchIndex];
    return html`
      <div class="match">
        <span class="match-number">${String(match.index + 1).padStart(2, "0")}</span>
        <span class="match-position">L${match.line}:${match.column}</span>
        <div class="diff-lines">
          <div class="diff-line before">
            <span class="diff-sign">−</span>
            <code
              >${match.leadingEllipsis ? "…" : ""}${match.oldPrefix}<mark
                >${match.oldMatch}</mark
              >${match.oldSuffix}${match.trailingEllipsis ? "…" : ""}</code
            >
          </div>
          <div class="diff-line after">
            <span class="diff-sign">+</span>
            <code
              >${match.leadingEllipsis ? "…" : ""}${match.newPrefix}<mark
                class=${match.replacement ? "" : "empty-mark"}
                >${match.replacement || "（空）"}</mark
              >${match.newSuffix}${match.trailingEllipsis ? "…" : ""}</code
            >
          </div>
        </div>
      </div>
    `;
  }

  private renderPreviewCard(preview: FilePreview): TemplateResult {
    const checked =
      this.isSelected(preview.file.id) && preview.matches.length > 0;
    const isCollapsed = this.collapsed[preview.file.id] ?? false;
    return html`
      <article class="preview-card ${checked ? "is-checked" : ""}">
        <header class="preview-head">
          ${preview.matches.length > 0
            ? html`
                <label class="file-check" title="纳入本次替换">
                  <input
                    type="checkbox"
                    .checked=${checked}
                    @change=${() => this.toggleSelection(preview.file.id)}
                  />
                  <span class="fake-check">${icon("check", 12)}</span>
                </label>
              `
            : html`<span class="applied-symbol">${icon("check", 14)}</span>`}
          <span class="preview-kind">${this.fileKind(preview.file.path)}</span>
          <div class="preview-title">
            <strong>${preview.file.name}</strong>
            <span>${preview.file.path} · ${this.formatBytes(preview.file.size)}</span>
          </div>
          ${preview.matches.length > 0
            ? html`<span class="change-badge"
                >${preview.matches.length} 处替换</span
              >`
            : html`<span class="change-badge applied">已应用</span>`}
          <button
            class="icon-button collapse-button ${isCollapsed ? "is-closed" : ""}"
            aria-label=${isCollapsed ? "展开预览" : "收起预览"}
            @click=${() => this.toggleCollapsed(preview.file.id)}
          >${icon("chevron", 18)}</button>
        </header>
        ${isCollapsed
          ? ""
          : preview.applied
            ? html`
                <div class="applied-note">
                  ${icon("check", 16)}
                  <span
                    >该规则已在当前文件上执行过，重复运行会自动跳过，不会叠加替换结果。</span
                  >
                </div>
              `
            : html`<div class="match-list">
                ${preview.matches.map((_, index) =>
                  this.renderMatch(preview, index),
                )}
              </div>`}
      </article>
    `;
  }

  private renderPreviewSection(): TemplateResult {
    const changedCount = this.changedPreviews().length;
    const visible = this.visiblePreviews();
    const ruleBroken = Boolean(this.ruleError());

    return html`
      <section class="panel preview-panel" aria-labelledby="preview-heading">
        <div class="preview-section-head">
          <div class="panel-heading">
            <div>
              <span class="section-index">03</span>
              <h2 id="preview-heading">变更预览</h2>
            </div>
          </div>
          <div class="preview-summary">
            <span>${this.totalMatches()} 处替换 · ${changedCount} 个文件有变更</span>
            <button
              class="text-button strong"
              ?disabled=${changedCount === 0 || ruleBroken}
              @click=${this.toggleAll}
            >
              ${this.allChangedSelected() ? "取消全选" : "全选文件"}
            </button>
          </div>
        </div>

        ${visible.length
          ? html`<div class="preview-list">
              ${visible.map((preview) => this.renderPreviewCard(preview))}
            </div>`
          : html`
              <div class="preview-empty">
                <span class="empty-orbit">${icon(ruleBroken ? "warning" : "layers", 28)}</span>
                <h3>${ruleBroken ? "规则需要修正" : "没有找到匹配内容"}</h3>
                <p>
                  ${ruleBroken
                    ? "检查查找表达式或关闭上下文限定后再试。"
                    : this.files.length
                      ? "试试缩短查找文本、关闭区分大小写，或添加前后上下文。"
                      : "先在左侧添加文本文件，替换结果会按文件逐一呈现。"}
                </p>
              </div>
            `}
      </section>
    `;
  }

  private renderActionBar(): TemplateResult {
    const selectedFiles = this.selectedPreviews();
    const selectedMatches = this.selectedMatchCount();
    const disabled = !selectedFiles.length || Boolean(this.ruleError());

    return html`
      <footer class="action-bar">
        <div class="output-name">
          <span class="output-label">OUTPUT</span>
          <label>
            <input
              .value=${this.outputName}
              aria-label="下载包名称"
              spellcheck="false"
              @input=${this.onOutputNameInput}
            />
            <span>.zip</span>
          </label>
        </div>
        <div class="action-summary">
          <strong>${selectedFiles.length}</strong> 个文件
          <span>·</span>
          <strong>${selectedMatches}</strong> 处替换
        </div>
        <button
          class="confirm-button"
          ?disabled=${disabled}
          @click=${this.executeSelected}
        >
          ${icon("download", 19)}
          <span>确认并下载</span>
          ${icon("arrow", 18)}
        </button>
      </footer>
    `;
  }

  render(): TemplateResult {
    return html`
      <header class="topbar">
        <div class="brand">
          <span class="brand-mark" aria-hidden="true">
            <span>换</span><span>文</span>
          </span>
          <span class="brand-copy">
            <strong>换文</strong>
            <small>MULTI-FILE REPLACE STUDIO</small>
          </span>
        </div>
        <div class="top-actions">
          <span class="local-chip">${icon("lock", 14)} 仅在本机处理</span>
          <button class="ghost-button" @click=${this.loadSamples}>
            ${icon("reset", 15)} 载入示例
          </button>
        </div>
      </header>

      <main class="layout">
        ${this.renderFileList()}
        <div class="workspace">
          <div class="workspace-scroll">
            <section class="hero">
              <div>
                <p class="eyebrow">BROWSER-LOCAL · BATCH REPLACE</p>
                <h1>改得准，<em>再落盘。</em></h1>
                <p class="hero-copy">
                  把散落在多个文件里的文本一次看清。逐文件审阅前后差异，
                  只把确认过的变更装进下载包。
                </p>
              </div>
              <div class="hero-stats">
                <div><strong>${this.files.length}</strong><span>文件</span></div>
                <i></i>
                <div><strong>${this.totalMatches()}</strong><span>待替换</span></div>
              </div>
            </section>
            ${this.renderRulePanel()}
            ${this.renderPreviewSection()}
          </div>
          ${this.renderActionBar()}
        </div>
      </main>

      ${this.toast
        ? html`
            <div class="toast ${this.toastTone}" role="status">
              <span class="toast-icon"
                >${icon(this.toastTone === "error" ? "warning" : "check", 15)}</span
              >
              ${this.toast}
            </div>
          `
        : ""}
    `;
  }
}

customElements.define("replace-studio", ReplaceStudio);
