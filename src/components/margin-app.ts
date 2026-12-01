import { icon } from "../icons";
import { tagOptions } from "../render-utils";
import { WorkspaceStore } from "../store";
import type { AppView, ExcerptDraft, Workspace } from "../types";
import { clamp, descendantsOf, escapeHtml, tagPath } from "../utils";
import { DocumentReader } from "./document-reader";
import { ExcerptShelf, type ShelfFilter } from "./excerpt-shelf";
import { InboxView } from "./inbox-view";
import { SourceView } from "./source-view";
import { TagTree } from "./tag-tree";

type DialogKind =
  | "tag-actions"
  | "create-tag"
  | "rename-tag"
  | "merge-tags"
  | "split-tag"
  | "delete-tag"
  | "move-batch"
  | "new-excerpt"
  | "edit-page"
  | "excerpt-detail"
  | "delete-excerpt"
  | "integrity"
  | "reset-data";

interface DialogState {
  kind: DialogKind;
  tagId?: string;
  parentId?: string | null;
  excerptId?: string;
  draft?: ExcerptDraft;
  pageNumber?: number;
}

interface ToastState {
  message: string;
  undo: boolean;
}

export class MarginApp extends HTMLElement {
  private store = new WorkspaceStore();
  private view: AppView = "reader";
  private selectedTagId: string | null = "shipping";
  private pageNumber = this.store.state.document.pages[0]?.number ?? 1;
  private filter: ShelfFilter = "all";
  private activeExcerptId: string | null = null;
  private focusExcerptId: string | null = null;
  private batchMode = false;
  private checkedTags = new Set<string>();
  private collapsedTags = new Set<string>();
  private dialog: DialogState | null = null;
  private toast: ToastState | null = null;
  private toastTimer: number | null = null;
  private unsubscribe: (() => void) | null = null;

  connectedCallback(): void {
    this.unsubscribe = this.store.subscribe(() => this.render());
    this.addEventListener("click", this.handleClick);
    [
      "tag-select",
      "tag-toggle",
      "tag-check",
      "tag-add-child",
      "tag-actions",
      "page-change",
      "edit-page",
      "excerpt-open",
      "excerpt-locate",
      "excerpt-create",
      "filter-change",
      "excerpt-assign",
      "excerpt-delete",
      "view-change"
    ].forEach((name) => this.addEventListener(name, this.handleCustomEvent));
    this.addEventListener("input", this.handleInput);
    window.addEventListener("keydown", this.handleKeydown);
    this.render();
  }

  disconnectedCallback(): void {
    this.unsubscribe?.();
    this.removeEventListener("click", this.handleClick);
    [
      "tag-select",
      "tag-toggle",
      "tag-check",
      "tag-add-child",
      "tag-actions",
      "page-change",
      "edit-page",
      "excerpt-open",
      "excerpt-locate",
      "excerpt-create",
      "filter-change",
      "excerpt-assign",
      "excerpt-delete",
      "view-change"
    ].forEach((name) => this.removeEventListener(name, this.handleCustomEvent));
    this.removeEventListener("input", this.handleInput);
    window.removeEventListener("keydown", this.handleKeydown);
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
  }

  private openDialog(dialog: DialogState): void {
    this.dialog = dialog;
    this.render();
    requestAnimationFrame(() => {
      const field = this.querySelector<HTMLElement>(".modal input, .modal select, .modal textarea");
      field?.focus();
    });
  }

  private closeDialog(): void {
    this.dialog = null;
    this.render();
  }

  private showToast(message: string, allowUndo = true): void {
    this.toast = { message, undo: allowUndo && Boolean(this.store.undoLabel) };
    this.render();
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toast = null;
      this.render();
    }, 5200);
  }

  private showModalError(message: string): void {
    const target = this.querySelector<HTMLElement>(".modal-error");
    if (target) {
      target.textContent = message;
      target.classList.add("is-visible");
    }
  }

  private navigate(view: AppView): void {
    this.view = view;
    this.render();
  }

  private locateExcerpt(excerptId: string): void {
    const excerpt = this.store.getExcerpt(excerptId);
    if (!excerpt) return;
    this.view = "reader";
    this.pageNumber = excerpt.page;
    this.activeExcerptId = excerpt.id;
    this.focusExcerptId = excerpt.id;
    this.render();
  }

  private renderShell(): string {
    const state = this.store.state;
    const report = this.store.integrity();
    const pending = report.orphanExcerpts.length + report.invalidAnchors.length;
    const issues = report.cycles.length + report.duplicateMembers.length + report.invalidAnchors.length;
    const selectedTag = this.selectedTagId ? this.store.getTag(this.selectedTagId) : undefined;
    const annotationCount = new Set(state.excerpts.map((excerpt) => excerpt.annotationId).filter(Boolean)).size;
    const currentMain =
      this.view === "inbox"
        ? `<inbox-view></inbox-view>`
        : this.view === "sources"
          ? `<source-view></source-view>`
          : `<div class="reader-grid"><document-reader></document-reader><excerpt-shelf></excerpt-shelf></div>`;

    return `
      <div class="app-shell">
        <header class="app-bar">
          <a class="brand" href="#" data-action="nav-reader" aria-label="页间首页">
            <span class="brand-mark"><i></i><i></i><i></i></span>
            <span class="brand-word">页间</span>
            <span class="brand-latin">MARGIN</span>
          </a>
          <div class="app-context">
            <span class="context-label">正在整理</span>
            <span class="context-title">${escapeHtml(state.document.title)}</span>
            <span class="context-divider">/</span>
            <span class="context-sub">${selectedTag ? escapeHtml(selectedTag.name) : "全部摘录"}</span>
          </div>
          <div class="app-actions">
            <button class="integrity-pill ${issues ? "has-issue" : ""}" data-action="open-integrity">
              ${icon(issues ? "alert" : "check", 14)}
              ${issues ? `${issues} 项结构问题` : "结构完好"}
            </button>
            <span class="local-pill"><i></i>仅本机</span>
            <span class="local-avatar" title="本地资料库">本</span>
          </div>
        </header>
        <div class="app-body">
          <aside class="sidebar">
            <nav class="primary-nav" aria-label="主要视图">
              <button class="${this.view === "reader" ? "is-active" : ""}" data-action="nav-view" data-view="reader">
                ${icon("book", 18)}<span>阅读台</span><kbd>1</kbd>
              </button>
              <button class="${this.view === "inbox" ? "is-active" : ""}" data-action="nav-view" data-view="inbox">
                ${icon("inbox", 18)}<span>待处理区</span>${pending ? `<b>${pending}</b>` : `<kbd>2</kbd>`}
              </button>
              <button class="${this.view === "sources" ? "is-active" : ""}" data-action="nav-view" data-view="sources">
                ${icon("page", 18)}<span>来源索引</span><kbd>3</kbd>
              </button>
            </nav>
            <div class="sidebar-rule"></div>
            <div class="tag-section-head">
              <div><span>标签结构</span><small>${state.tags.length} 个</small></div>
              <div class="tag-head-actions">
                <button class="icon-button tiny" data-action="new-root-tag" title="新建顶级标签" aria-label="新建顶级标签">${icon("plus", 15)}</button>
                <button class="text-icon-button ${this.batchMode ? "is-active" : ""}" data-action="toggle-batch" title="批量移动标签">${icon("move", 15)}</button>
              </div>
            </div>
            <div class="tag-tree-scroll">
              <tag-tree></tag-tree>
            </div>
            ${
              this.batchMode
                ? `<div class="batch-dock">
                    <div><span>批量重排</span><strong>已选 ${this.checkedTags.size} 个</strong></div>
                    <div>
                      <button class="primary-button small" data-action="batch-move" ${this.checkedTags.size ? "" : "disabled"}>选择目标</button>
                      <button class="icon-button tiny" data-action="toggle-batch" title="退出批量模式">${icon("close", 14)}</button>
                    </div>
                  </div>`
                : ""
            }
            <div class="sidebar-footer">
              <button data-action="export-data">${icon("external", 14)} 导出本地备份</button>
              <button data-action="reset-data">${icon("refresh", 14)} 恢复示例</button>
              <span class="storage-status"><i></i>浏览器本地存储</span>
            </div>
          </aside>
          <main class="main-area">
            <header class="workspace-head">
              <div class="doc-heading">
                <div class="breadcrumb"><span>资料库</span><b>/</b><span>田野笔记</span><b>/</b><em>${selectedTag ? escapeHtml(selectedTag.name) : "全部摘录"}</em></div>
                <div class="doc-title-line">
                  <h1>${escapeHtml(state.document.title)}</h1>
                  <span class="edition-tag">${escapeHtml(state.document.edition)}</span>
                </div>
                <p>${escapeHtml(state.document.subtitle)} <span>·</span> ${escapeHtml(state.document.author)}</p>
              </div>
              <div class="head-summary">
                <div><strong>${state.excerpts.length}</strong><span>摘录</span></div>
                <div><strong>${state.document.pages.length}</strong><span>页</span></div>
                <div><strong>${annotationCount}</strong><span>批注</span></div>
                <button class="head-issue ${issues ? "has-issue" : ""}" data-action="open-integrity">
                  ${icon(issues ? "alert" : "check", 16)}
                  <span><b>${issues ? "需要检查" : "数据完整"}</b><small>${issues ? `${issues} 项问题` : "循环 · 重复 · 锚点"}</small></span>
                </button>
              </div>
            </header>
            <div class="main-content">${currentMain}</div>
          </main>
        </div>
      </div>
      ${this.renderDialog()}
      ${this.renderToast()}
    `;
  }

  private render(): void {
    this.innerHTML = this.renderShell();
    const tree = this.querySelector<TagTree>("tag-tree");
    tree?.setData({
      workspace: this.store.state,
      selectedTagId: this.selectedTagId,
      batchMode: this.batchMode,
      checkedIds: [...this.checkedTags],
      collapsedIds: [...this.collapsedTags]
    });
    if (this.view === "reader") {
      this.querySelector<DocumentReader>("document-reader")?.setData({
        workspace: this.store.state,
        pageNumber: this.pageNumber,
        focusExcerptId: this.focusExcerptId
      });
      this.querySelector<ExcerptShelf>("excerpt-shelf")?.setData({
        workspace: this.store.state,
        selectedTagId: this.selectedTagId,
        pageNumber: this.pageNumber,
        filter: this.filter,
        activeExcerptId: this.activeExcerptId
      });
      this.focusExcerptId = null;
    }
    if (this.view === "inbox") {
      this.querySelector<InboxView>("inbox-view")?.setData({
        workspace: this.store.state,
        currentPage: this.pageNumber
      });
    }
    if (this.view === "sources") {
      this.querySelector<SourceView>("source-view")?.setData(this.store.state);
    }
  }

  private handleClick = (event: Event): void => {
    const target = event.target as HTMLElement;
    if (target.classList.contains("modal-backdrop")) {
      this.closeDialog();
      return;
    }
    if (target.closest("[data-dialog-close]")) {
      this.closeDialog();
      return;
    }
    const modalAction = target.closest<HTMLElement>("[data-modal-action]");
    if (modalAction) {
      this.handleModalAction(modalAction);
      return;
    }
    const actionTarget = target.closest<HTMLElement>("[data-action]");
    if (!actionTarget) return;
    const action = actionTarget.dataset.action;
    if (action === "nav-reader" || (action === "nav-view" && actionTarget.dataset.view === "reader")) {
      event.preventDefault();
      this.navigate("reader");
    }
    if (action === "nav-view") {
      this.navigate((actionTarget.dataset.view as AppView) ?? "reader");
    }
    if (action === "new-root-tag") this.openDialog({ kind: "create-tag", parentId: null });
    if (action === "toggle-batch") {
      this.batchMode = !this.batchMode;
      if (!this.batchMode) this.checkedTags.clear();
      this.render();
    }
    if (action === "batch-move" && this.checkedTags.size) {
      this.openDialog({ kind: "move-batch" });
    }
    if (action === "open-integrity") this.openDialog({ kind: "integrity" });
    if (action === "reset-data") this.openDialog({ kind: "reset-data" });
    if (action === "export-data") this.exportData();
    if (action === "undo") {
      const result = this.store.undo();
      this.showToast(result.message, false);
    }
    if (action === "dismiss-toast") {
      this.toast = null;
      this.render();
    }
  };

  private handleCustomEvent = (event: Event): void => {
    const detail = ((event as CustomEvent).detail ?? {}) as Record<string, unknown>;
    switch (event.type) {
      case "tag-select":
        this.selectedTagId = String(detail.tagId ?? "") || null;
        this.filter = "all";
        this.view = "reader";
        this.render();
        break;
      case "tag-toggle": {
        const tagId = String(detail.tagId ?? "");
        if (this.collapsedTags.has(tagId)) this.collapsedTags.delete(tagId);
        else this.collapsedTags.add(tagId);
        this.render();
        break;
      }
      case "tag-check": {
        const tagId = String(detail.tagId ?? "");
        if (this.checkedTags.has(tagId)) this.checkedTags.delete(tagId);
        else this.checkedTags.add(tagId);
        this.render();
        break;
      }
      case "tag-add-child":
        this.openDialog({ kind: "create-tag", parentId: String(detail.tagId ?? "") });
        break;
      case "tag-actions":
        this.openDialog({ kind: "tag-actions", tagId: String(detail.tagId ?? "") });
        break;
      case "page-change": {
        const pages = this.store.state.document.pages;
        const index = pages.findIndex((page) => page.number === this.pageNumber);
        const next = clamp(index + Number(detail.delta ?? 0), 0, pages.length - 1);
        this.pageNumber = pages[next]?.number ?? this.pageNumber;
        this.focusExcerptId = null;
        this.render();
        break;
      }
      case "edit-page":
        this.openDialog({ kind: "edit-page", pageNumber: this.pageNumber });
        break;
      case "excerpt-open":
        this.activeExcerptId = String(detail.excerptId ?? "") || null;
        this.openDialog({ kind: "excerpt-detail", excerptId: this.activeExcerptId ?? undefined });
        break;
      case "excerpt-locate":
        this.locateExcerpt(String(detail.excerptId ?? ""));
        break;
      case "excerpt-create":
        this.openDialog({
          kind: "new-excerpt",
          draft: detail as unknown as ExcerptDraft
        });
        break;
      case "filter-change":
        this.filter = (detail.filter as ShelfFilter) ?? "all";
        this.render();
        break;
      case "excerpt-assign": {
        const result = this.store.assignTag(String(detail.excerptId ?? ""), String(detail.tagId ?? ""));
        this.showToast(result.message, result.ok);
        break;
      }
      case "excerpt-delete":
        this.openDialog({ kind: "delete-excerpt", excerptId: String(detail.excerptId ?? "") });
        break;
      case "view-change":
        this.navigate((detail.view as AppView) ?? "reader");
        break;
    }
  };

  private handleInput = (event: Event): void => {
    const target = event.target as HTMLInputElement;
    if (!target.matches("[data-split-child]")) return;
    const names = [...this.querySelectorAll<HTMLInputElement>("[data-split-child]")].map(
      (input) => input.value.trim() || "未命名子标签"
    );
    this.querySelectorAll<HTMLSelectElement>('select[name="split-target"]').forEach((select) => {
      [...select.options].forEach((option, index) => {
        option.textContent = names[index] ?? `子标签 ${index + 1}`;
      });
    });
  };

  private exportData(): void {
    const blob = new Blob([JSON.stringify(this.store.state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `页间备份-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    this.showToast("本地备份已导出，不包含任何账号信息", false);
  }

  private renderToast(): string {
    if (!this.toast) return "";
    return `
      <div class="toast" role="status">
        <span class="toast-icon">${icon("check", 15)}</span>
        <span>${escapeHtml(this.toast.message)}</span>
        ${this.toast.undo ? `<button data-action="undo">${icon("undo", 14)} 撤销</button>` : ""}
        <button class="toast-close" data-action="dismiss-toast" aria-label="关闭提示">${icon("close", 13)}</button>
      </div>
    `;
  }

  private tagCheckboxes(workspace: Workspace, selectedIds: string[] = []): string {
    const selected = new Set(selectedIds);
    const renderNodes = (parentId: string | null, depth: number): string =>
      workspace.tags
        .filter((tag) => tag.parentId === parentId)
        .map(
          (tag) => `
            <div class="tag-option-node">
              <label class="tag-option">
                <input type="checkbox" name="excerpt-tag" value="${tag.id}" ${selected.has(tag.id) ? "checked" : ""}>
                <span class="tag-option-box">${icon("check", 11)}</span>
                <i style="--tag-color:${tag.color}"></i>
                <span>${escapeHtml(tag.name)}</span>
              </label>
              ${renderNodes(tag.id, depth + 1)}
            </div>
          `
        )
        .join("");
    return `<div class="tag-option-list">${renderNodes(null, 0)}</div>`;
  }

  private renderDialog(): string {
    if (!this.dialog) return "";
    const content = this.renderDialogContent(this.dialog);
    if (!content) return "";
    return `
      <div class="modal-backdrop">
        <section class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          ${content}
        </section>
      </div>
    `;
  }

  private modalHeader(kicker: string, title: string, description = ""): string {
    return `
      <header class="modal-head">
        <div>
          <span class="modal-kicker">${escapeHtml(kicker)}</span>
          <h2 id="modal-title">${escapeHtml(title)}</h2>
          ${description ? `<p>${escapeHtml(description)}</p>` : ""}
        </div>
        <button class="icon-button" data-dialog-close aria-label="关闭">${icon("close", 17)}</button>
      </header>
    `;
  }

  private renderDialogContent(dialog: DialogState): string {
    const state = this.store.state;
    switch (dialog.kind) {
      case "tag-actions": {
        const tag = dialog.tagId ? this.store.getTag(dialog.tagId) : undefined;
        if (!tag) return "";
        const path = tagPath(state.tags, tag.id);
        const direct = this.store.directCount(tag.id);
        const total = this.store.treeCount(tag.id);
        return `
          ${this.modalHeader("TAG OPERATIONS / 标签操作", tag.name, "重命名、合并或拆分都不会丢失摘录来源。")}
          <div class="tag-identity" style="--tag-color:${tag.color}">
            <span class="large-dot"></span>
            <div><strong>${path.map((item) => escapeHtml(item.name)).join(" <i>/</i> ")}</strong><small>直属 ${direct} 条 · 含子标签 ${total} 条</small></div>
          </div>
          <div class="action-grid">
            <button data-modal-action="rename-tag">${icon("edit", 18)}<strong>重命名</strong><span>只改变标签名称</span></button>
            <button data-modal-action="add-child-tag">${icon("plus", 18)}<strong>新建子标签</strong><span>在其下增加层级</span></button>
            <button data-modal-action="merge-tags">${icon("merge", 18)}<strong>合并标签</strong><span>摘录与来源全部保留</span></button>
            <button data-modal-action="split-tag">${icon("split", 18)}<strong>拆分标签</strong><span>选择成员与子标签</span></button>
          </div>
          <footer class="modal-foot">
            <button class="danger-link" data-modal-action="delete-tag">${icon("trash", 14)} 删除此标签</button>
            <button class="quiet-button" data-dialog-close>取消</button>
          </footer>
        `;
      }
      case "create-tag": {
        const parent = dialog.parentId ? this.store.getTag(dialog.parentId) : undefined;
        return `
          ${this.modalHeader(
            "NEW TAG / 新建标签",
            parent ? `在「${parent.name}」下新建` : "新建顶级标签",
            parent ? "新标签会继承父级颜色，构成清晰的层级。" : "顶级标签适合划分主要主题。"
          )}
          <label class="field">
            <span>标签名称</span>
            <input id="tag-name-input" type="text" maxlength="32" placeholder="例如：堤岸生活" autocomplete="off">
          </label>
          <p class="modal-error"></p>
          <footer class="modal-foot">
            <button class="quiet-button" data-dialog-close>取消</button>
            <button class="primary-button" data-modal-action="create-tag-submit">${icon("plus", 15)} 创建标签</button>
          </footer>
        `;
      }
      case "rename-tag": {
        const tag = dialog.tagId ? this.store.getTag(dialog.tagId) : undefined;
        if (!tag) return "";
        return `
          ${this.modalHeader("RENAME / 重命名", "给标签一个新的名字", "摘录、子标签和来源关联保持不变。")}
          <label class="field">
            <span>标签名称</span>
            <input id="rename-input" type="text" maxlength="32" value="${escapeHtml(tag.name)}" autocomplete="off">
          </label>
          <p class="modal-error"></p>
          <footer class="modal-foot">
            <button class="quiet-button" data-dialog-close>取消</button>
            <button class="primary-button" data-modal-action="rename-tag-submit">保存名称</button>
          </footer>
        `;
      }
      case "merge-tags": {
        const source = dialog.tagId ? this.store.getTag(dialog.tagId) : undefined;
        if (!source) return "";
        const descendants = descendantsOf(state.tags, source.id);
        const excluded = new Set([source.id, ...descendants.map((tag) => tag.id)]);
        const sourceExcerpts = this.store.tagExcerpts(source.id);
        const targets = state.tags.filter((tag) => !excluded.has(tag.id));
        return `
          ${this.modalHeader(
            "MERGE / 合并标签",
            `将「${source.name}」并入其他标签`,
            "来源标签的全部摘录、来源页码与批注引用会完整转移。"
          )}
          <div class="merge-visual">
            <div class="merge-source" style="--tag-color:${source.color}">
              <span class="large-dot"></span>
              <div><small>来源标签</small><strong>${escapeHtml(source.name)}</strong></div>
            </div>
            <span class="merge-arrow">${icon("merge", 22)}</span>
            <label class="merge-target">
              <small>目标标签</small>
              <select id="merge-target" ${targets.length ? "" : "disabled"}>
                <option value="">选择要并入的标签…</option>
                ${tagOptions(state, "", excluded)}
              </select>
            </label>
          </div>
          <div class="preserve-strip">
            ${icon("check", 15)}
            <span><strong>${sourceExcerpts.length} 条摘录全部保留</strong>，每条均带原来源页码</span>
          </div>
          <div class="source-preview-list">
            ${sourceExcerpts
              .slice(0, 4)
              .map(
                (excerpt) =>
                  `<div><span>P.${excerpt.sourcePage}</span><q>${escapeHtml(excerpt.quote.slice(0, 32))}${excerpt.quote.length > 32 ? "…" : ""}</q></div>`
              )
              .join("")}
            ${sourceExcerpts.length > 4 ? `<small>另有 ${sourceExcerpts.length - 4} 条摘录同样保留</small>` : ""}
          </div>
          <p class="modal-error"></p>
          <footer class="modal-foot">
            <button class="quiet-button" data-dialog-close>取消</button>
            <button class="primary-button" data-modal-action="merge-submit" ${targets.length ? "" : "disabled"}>
              ${icon("merge", 15)} 合并并保留全部
            </button>
          </footer>
        `;
      }
      case "split-tag": {
        const source = dialog.tagId ? this.store.getTag(dialog.tagId) : undefined;
        if (!source) return "";
        const members = this.store.tagExcerpts(source.id);
        const branchNames = this.uniqueBranchNames(source.id);
        return `
          ${this.modalHeader(
            "SPLIT / 拆分标签",
            `拆分「${source.name}」`,
            "先定义子标签，再逐条勾选成员并指定归属。未选中的摘录留在原标签。"
          )}
          <div class="split-steps">
            <div class="split-step">
              <div class="step-label"><span>01</span><div><strong>定义子标签</strong><small>至少填写一个名称</small></div></div>
              <div class="split-child-fields">
                <label><span>A</span><input type="text" data-split-child="0" maxlength="28" value="${escapeHtml(branchNames[0])}"></label>
                <label><span>B</span><input type="text" data-split-child="1" maxlength="28" value="${escapeHtml(branchNames[1])}"></label>
              </div>
            </div>
            <div class="split-step split-members">
              <div class="step-label"><span>02</span><div><strong>选择成员与归属</strong><small>${members.length} 条直属摘录</small></div></div>
              ${
                members.length
                  ? members
                      .map(
                        (excerpt) => `
                        <label class="split-member-row">
                          <input type="checkbox" name="split-member" value="${excerpt.id}">
                          <span class="member-check">${icon("check", 11)}</span>
                          <span class="member-source">P.${excerpt.sourcePage}</span>
                          <q>${escapeHtml(excerpt.quote)}</q>
                          <select name="split-target">${branchNames
                            .map((name, index) => `<option value="${index}">${escapeHtml(name)}</option>`)
                            .join("")}</select>
                        </label>
                      `
                      )
                      .join("")
                  : `<div class="queue-empty compact"><strong>没有可拆分的直属成员</strong><span>可以先向该标签加入摘录。</span></div>`
              }
            </div>
          </div>
          <div class="preserve-strip is-warning">${icon("alert", 15)}<span>勾选成员后，它们会从原标签移入对应子标签，来源与批注保持不变。</span></div>
          <p class="modal-error"></p>
          <footer class="modal-foot">
            <button class="quiet-button" data-dialog-close>取消</button>
            <button class="primary-button" data-modal-action="split-submit" ${members.length ? "" : "disabled"}>
              ${icon("split", 15)} 确认拆分
            </button>
          </footer>
        `;
      }
      case "delete-tag": {
        const tag = dialog.tagId ? this.store.getTag(dialog.tagId) : undefined;
        if (!tag) return "";
        const direct = this.store.tagExcerpts(tag.id);
        const becomesOrphan = direct.filter((excerpt) => excerpt.tagIds.length === 1).length;
        return `
          ${this.modalHeader("DELETE / 删除标签", `删除「${tag.name}」？`, "子标签会上移一层；摘录本身绝不会被静默删除。")}
          <div class="danger-panel">
            ${icon("alert", 20)}
            <div>
              <strong>${direct.length} 条直属摘录将保留</strong>
              <p>${becomesOrphan ? `其中 ${becomesOrphan} 条只属于此标签，会进入待处理区等待重新归类。` : "这些摘录仍属于其他标签，不会成为孤立条目。"}</p>
            </div>
          </div>
          <div class="delete-facts">
            <span>${icon("folder", 15)} ${descendantsOf(state.tags, tag.id).length} 个子标签上移</span>
            <span>${icon("link", 15)} 来源页码与批注引用保留</span>
          </div>
          <p class="modal-error"></p>
          <footer class="modal-foot">
            <button class="quiet-button" data-dialog-close>取消</button>
            <button class="danger-button" data-modal-action="delete-tag-submit">${icon("trash", 15)} 删除标签</button>
          </footer>
        `;
      }
      case "move-batch": {
        const moving = state.tags.filter((tag) => this.checkedTags.has(tag.id));
        const excluded = new Set<string>();
        for (const tag of moving) {
          excluded.add(tag.id);
          descendantsOf(state.tags, tag.id).forEach((child) => excluded.add(child.id));
        }
        return `
          ${this.modalHeader(
            "BATCH MOVE / 批量重排",
            `移动 ${moving.length} 个标签`,
            "整批变更只记录为一次操作，可完整撤销。"
          )}
          <div class="moving-chips">
            ${moving.map((tag) => `<span style="--tag-color:${tag.color}"><i></i>${escapeHtml(tag.name)}</span>`).join("")}
          </div>
          <label class="field">
            <span>目标层级</span>
            <select id="batch-parent">
              <option value="">移至顶级</option>
              ${tagOptions(state, "", excluded)}
            </select>
          </label>
          <div class="preserve-strip">${icon("undo", 15)}<span>移动后可在提示条中一次性撤销，恢复全部层级。</span></div>
          <p class="modal-error"></p>
          <footer class="modal-foot">
            <button class="quiet-button" data-dialog-close>取消</button>
            <button class="primary-button" data-modal-action="batch-move-submit">${icon("move", 15)} 应用批量重排</button>
          </footer>
        `;
      }
      default:
        return this.renderWorkDialog(dialog);
    }
  }

  private uniqueBranchNames(parentId: string): [string, string] {
    const parentName = this.store.getTag(parentId)?.name ?? "分支";
    const existing = new Set(
      this.store.state.tags.filter((tag) => tag.parentId === parentId).map((tag) => tag.name)
    );
    const pick = (letter: string): string => {
      let name = `${parentName} · 分支 ${letter}`;
      let suffix = 2;
      while (existing.has(name)) {
        name = `${parentName} · 分支 ${letter}${suffix}`;
        suffix += 1;
      }
      existing.add(name);
      return name;
    };
    return [pick("A"), pick("B")];
  }

  private renderWorkDialog(dialog: DialogState): string {
    const state = this.store.state;
    if (dialog.kind === "new-excerpt") {
      const draft = dialog.draft;
      if (!draft) return "";
      return `
        ${this.modalHeader("NEW EXCERPT / 新建摘录", "保存这段正文", "摘录会锚定到当前文字，并保存来源页码。")}
        <div class="quote-preview">
          <span>${icon("quote", 17)} P.${draft.sourcePage} · 第 ${draft.paragraph + 1} 段</span>
          <blockquote>${escapeHtml(draft.quote)}</blockquote>
        </div>
        <div class="dialog-section">
          <div class="dialog-section-head"><strong>归入标签</strong><span>可多选；不选则进入待处理区</span></div>
          ${this.tagCheckboxes(state, this.selectedTagId ? [this.selectedTagId] : [])}
        </div>
        <label class="field">
          <span>批注引用 <small>可选</small></span>
          <textarea id="new-note" rows="3" maxlength="300" placeholder="写下需要与这段摘录关联的批注…"></textarea>
        </label>
        <p class="modal-error"></p>
        <footer class="modal-foot">
          <button class="quiet-button" data-dialog-close>取消</button>
          <button class="primary-button" data-modal-action="save-excerpt">${icon("quote", 15)} 保存摘录</button>
        </footer>
      `;
    }
    if (dialog.kind === "edit-page") {
      const page = state.document.pages.find((item) => item.number === dialog.pageNumber);
      if (!page) return "";
      return `
        ${this.modalHeader(
          "EDIT TEXT / 编辑正文",
          `编辑第 ${page.number} 页`,
          "段落之间用空行分隔。保存后会自动按引文重新定位全部锚点。"
        )}
        <div class="anchor-notice">
          ${icon("link", 17)}
          <span>原文改动后，系统会在全文中查找引文：能找到则自动迁移；找不到则标记失效并送入待处理区。</span>
        </div>
        <label class="field">
          <span>页面正文</span>
          <textarea id="page-text" class="page-editor" rows="15">${escapeHtml(page.paragraphs.join("\n\n"))}</textarea>
        </label>
        <p class="modal-error"></p>
        <footer class="modal-foot">
          <button class="quiet-button" data-dialog-close>取消</button>
          <button class="primary-button" data-modal-action="save-page">${icon("check", 15)} 保存并校验锚点</button>
        </footer>
      `;
    }
    if (dialog.kind === "excerpt-detail") {
      const excerpt = dialog.excerptId ? this.store.getExcerpt(dialog.excerptId) : undefined;
      if (!excerpt) return "";
      const annotation = this.store.getAnnotation(excerpt.annotationId);
      const available = state.tags.filter((tag) => !excerpt.tagIds.includes(tag.id));
      return `
        ${this.modalHeader("EXCERPT / 摘录详情", `来源第 ${excerpt.sourcePage} 页`, "原文锚点、批注与标签关联集中在这里。")}
        <div class="detail-quote"><span>${icon("quote", 16)}</span><blockquote>${escapeHtml(excerpt.quote)}</blockquote></div>
        <div class="detail-meta">
          <span>${icon("page", 14)} 来源 P.${excerpt.sourcePage}</span>
          <span>${icon("link", 14)} 正文 P.${excerpt.page}</span>
          <span class="${excerpt.anchorStatus === "invalid" ? "is-danger" : ""}">${icon(excerpt.anchorStatus === "invalid" ? "alert" : "check", 14)} ${excerpt.anchorStatus === "invalid" ? "锚点失效" : "锚点有效"}</span>
        </div>
        <div class="dialog-section">
          <div class="dialog-section-head"><strong>所属标签</strong><span>${excerpt.tagIds.length || "未归类"}</span></div>
          <div class="detail-tags">
            ${
              excerpt.tagIds.length
                ? excerpt.tagIds
                    .map((tagId) => {
                      const tag = this.store.getTag(tagId);
                      return tag
                        ? `<span class="tag-chip" style="--chip-color:${tag.color}"><i></i>${escapeHtml(tag.name)}
                            <button data-modal-action="remove-excerpt-tag" data-tag-id="${tag.id}" title="移除此标签">${icon("close", 10)}</button></span>`
                        : "";
                    })
                    .join("")
                : `<span class="tag-chip is-empty">待处理</span>`
            }
          </div>
          ${
            available.length
              ? `<div class="inline-form">
                  <select id="detail-add-tag"><option value="">加入其他标签…</option>${tagOptions(state)}</select>
                  <button class="quiet-button" data-modal-action="add-excerpt-tag">添加</button>
                </div>`
              : ""
          }
        </div>
        ${
          annotation
            ? `<div class="dialog-section">
                <div class="dialog-section-head"><strong>${escapeHtml(annotation.label)}</strong><span>批注引用</span></div>
                <textarea id="detail-annotation" rows="3" maxlength="300">${escapeHtml(annotation.note)}</textarea>
                <div class="annotation-save"><button class="quiet-button small" data-modal-action="update-annotation">保存批注</button></div>
              </div>`
            : ""
        }
        <p class="modal-error"></p>
        <footer class="modal-foot space-between">
          <button class="danger-link" data-modal-action="delete-excerpt-open">${icon("trash", 14)} 删除摘录</button>
          <div>
            <button class="quiet-button" data-dialog-close>关闭</button>
            <button class="primary-button" data-modal-action="locate-detail">${icon("book", 15)} 定位正文</button>
          </div>
        </footer>
      `;
    }
    if (dialog.kind === "delete-excerpt") {
      const excerpt = dialog.excerptId ? this.store.getExcerpt(dialog.excerptId) : undefined;
      if (!excerpt) return "";
      return `
        ${this.modalHeader("DELETE EXCERPT / 删除摘录", "确认删除这条摘录？", "这是删除摘录本身，而不只是移除标签。")}
        <div class="quote-preview small"><span>P.${excerpt.sourcePage}</span><blockquote>${escapeHtml(excerpt.quote)}</blockquote></div>
        <div class="danger-panel">${icon("alert", 20)}<div><strong>删除后可立即撤销</strong><p>原文不会受到影响，来源与批注会随摘录一起移除。</p></div></div>
        <p class="modal-error"></p>
        <footer class="modal-foot">
          <button class="quiet-button" data-dialog-close>取消</button>
          <button class="danger-button" data-modal-action="delete-excerpt-submit">${icon("trash", 15)} 删除摘录</button>
        </footer>
      `;
    }
    if (dialog.kind === "integrity") {
      const report = this.store.integrity();
      const issueCount = report.cycles.length + report.duplicateMembers.length + report.invalidAnchors.length;
      return `
        ${this.modalHeader("INTEGRITY / 结构检查", issueCount ? `发现 ${issueCount} 项结构问题` : "标签与锚点结构完好", "每次合并、拆分、移动和正文编辑后都会重新校验。")}
        <div class="integrity-status ${issueCount ? "has-issue" : ""}">
          ${icon(issueCount ? "alert" : "check", 24)}
          <div><strong>${issueCount ? "需要处理" : "全部通过"}</strong><span>循环层级 ${report.cycles.length} · 重复成员 ${report.duplicateMembers.length} · 失效锚点 ${report.invalidAnchors.length}</span></div>
        </div>
        <div class="integrity-list">
          <div><span class="integrity-icon">${icon("layers", 15)}</span><div><strong>循环层级</strong><small>${report.cycles.length ? report.cycles.map((cycle) => escapeHtml(cycle.join(" → "))).join("；") : "没有标签互为上下级"}</small></div></div>
          <div><span class="integrity-icon">${icon("check", 15)}</span><div><strong>重复成员</strong><small>${report.duplicateMembers.length ? `${report.duplicateMembers.length} 条摘录在同一标签内出现多次` : "每条摘录在同一标签中只出现一次"}</small></div></div>
          <div><span class="integrity-icon">${icon("link", 15)}</span><div><strong>正文锚点</strong><small>${report.invalidAnchors.length ? `${report.invalidAnchors.length} 条引文无法在正文中定位` : "全部引文均可定位"}</small></div></div>
          <div><span class="integrity-icon">${icon("inbox", 15)}</span><div><strong>待处理摘录</strong><small>${report.orphanExcerpts.length ? `${report.orphanExcerpts.length} 条摘录没有标签，仍完整保留` : "没有丢失标签的摘录"}</small></div></div>
        </div>
        <footer class="modal-foot space-between">
          <span class="local-only-note">${icon("database", 14)} 检查仅在本机运行</span>
          <div>
            <button class="quiet-button" data-modal-action="open-inbox">查看待处理</button>
            <button class="primary-button" data-dialog-close>完成</button>
          </div>
        </footer>
      `;
    }
    if (dialog.kind === "reset-data") {
      return `
        ${this.modalHeader("RESET / 恢复示例", "用示例资料替换当前内容？", "当前标签、摘录与编辑记录会被覆盖。操作仍可撤销一次。")}
        <div class="danger-panel">${icon("alert", 20)}<div><strong>所有内容仅在此浏览器中</strong><p>建议先导出本地备份，再恢复示例。</p></div></div>
        <p class="modal-error"></p>
        <footer class="modal-foot">
          <button class="quiet-button" data-dialog-close>取消</button>
          <button class="primary-button" data-modal-action="reset-submit">${icon("refresh", 15)} 恢复示例</button>
        </footer>
      `;
    }
    return "";
  }

  private handleModalAction(target: HTMLElement): void {
    const dialog = this.dialog;
    if (!dialog) return;
    const action = target.dataset.modalAction;
    if (action === "rename-tag" || action === "add-child-tag" || action === "merge-tags" || action === "split-tag" || action === "delete-tag") {
      const nextKind =
        action === "rename-tag"
          ? "rename-tag"
          : action === "merge-tags"
            ? "merge-tags"
            : action === "split-tag"
              ? "split-tag"
              : action === "delete-tag"
                ? "delete-tag"
                : "create-tag";
      this.openDialog(
        nextKind === "create-tag"
          ? { kind: "create-tag", parentId: dialog.tagId ?? null }
          : { kind: nextKind, tagId: dialog.tagId }
      );
      return;
    }
    if (action === "create-tag-submit") {
      const name = this.querySelector<HTMLInputElement>("#tag-name-input")?.value ?? "";
      const result = this.store.createTag(name, dialog.parentId ?? null);
      if (!result.ok) return this.showModalError(result.message);
      if (dialog.parentId) this.collapsedTags.delete(dialog.parentId);
      this.closeDialog();
      this.showToast(result.message);
      return;
    }
    if (action === "rename-tag-submit") {
      const name = this.querySelector<HTMLInputElement>("#rename-input")?.value ?? "";
      const result = this.store.renameTag(dialog.tagId ?? "", name);
      if (!result.ok) return this.showModalError(result.message);
      this.closeDialog();
      this.showToast(result.message);
      return;
    }
    if (action === "merge-submit") {
      const targetId = this.querySelector<HTMLSelectElement>("#merge-target")?.value ?? "";
      if (!targetId) return this.showModalError("请选择目标标签");
      const sourceId = dialog.tagId ?? "";
      const result = this.store.mergeTags(sourceId, targetId);
      if (!result.ok) return this.showModalError(result.message);
      if (this.selectedTagId === sourceId) this.selectedTagId = targetId;
      this.closeDialog();
      this.showToast(result.message);
      return;
    }
    if (action === "split-submit") {
      const names = [...this.querySelectorAll<HTMLInputElement>("[data-split-child]")].map((input) => input.value.trim());
      const members = [...this.querySelectorAll<HTMLInputElement>('input[name="split-member"]:checked')];
      if (!members.length) return this.showModalError("请至少选择一条摘录");
      if (!names.some(Boolean)) return this.showModalError("请至少填写一个子标签名称");
      const specs = names.map((name) => ({ name, excerptIds: [] as string[] }));
      for (const member of members) {
        const index = Number(member.closest(".split-member-row")?.querySelector<HTMLSelectElement>("select")?.value ?? 0);
        if (!specs[index]?.name) return this.showModalError("所选摘录指向了空白的子标签");
        specs[index].excerptIds.push(member.value);
      }
      const validSpecs = specs.filter((spec) => spec.name);
      const result = this.store.splitTag(dialog.tagId ?? "", validSpecs);
      if (!result.ok) return this.showModalError(result.message);
      this.closeDialog();
      this.showToast(result.message);
      return;
    }
    if (action === "delete-tag-submit") {
      const tag = dialog.tagId ? this.store.getTag(dialog.tagId) : undefined;
      if (!tag) return;
      const orphanCount = this.store
        .tagExcerpts(tag.id)
        .filter((excerpt) => excerpt.tagIds.length === 1).length;
      const parentId = tag.parentId;
      const result = this.store.deleteTag(tag.id);
      if (!result.ok) return this.showModalError(result.message);
      if (this.selectedTagId === tag.id) this.selectedTagId = parentId;
      if (orphanCount) this.view = "inbox";
      this.closeDialog();
      this.showToast(result.message);
      return;
    }
    if (action === "batch-move-submit") {
      const parentId = this.querySelector<HTMLSelectElement>("#batch-parent")?.value || null;
      const result = this.store.moveTags([...this.checkedTags], parentId);
      if (!result.ok) return this.showModalError(result.message);
      this.batchMode = false;
      this.checkedTags.clear();
      this.closeDialog();
      this.showToast(result.message);
      return;
    }
    if (action === "save-excerpt") {
      const tagIds = [...this.querySelectorAll<HTMLInputElement>('input[name="excerpt-tag"]:checked')].map(
        (input) => input.value
      );
      const note = this.querySelector<HTMLTextAreaElement>("#new-note")?.value ?? "";
      const result = this.store.createExcerpt(dialog.draft as ExcerptDraft, tagIds, note);
      if (!result.ok) return this.showModalError(result.message);
      if (!tagIds.length) this.view = "inbox";
      this.closeDialog();
      this.showToast(result.message);
      return;
    }
    if (action === "save-page") {
      const text = this.querySelector<HTMLTextAreaElement>("#page-text")?.value ?? "";
      const paragraphs = text
        .split(/\n\s*\n/)
        .map((paragraph) => paragraph.trim())
        .filter(Boolean);
      const result = this.store.editPage(dialog.pageNumber ?? this.pageNumber, paragraphs);
      if (!result.ok) return this.showModalError(result.message);
      this.closeDialog();
      this.showToast(result.message);
      return;
    }
    if (action === "remove-excerpt-tag") {
      const tagId = target.dataset.tagId ?? "";
      const result = this.store.removeTagFromExcerpt(dialog.excerptId ?? "", tagId);
      this.showToast(result.message, result.ok);
      return;
    }
    if (action === "add-excerpt-tag") {
      const tagId = this.querySelector<HTMLSelectElement>("#detail-add-tag")?.value ?? "";
      const result = this.store.assignTag(dialog.excerptId ?? "", tagId);
      this.showToast(result.message, result.ok);
      return;
    }
    if (action === "update-annotation") {
      const annotationId = dialog.excerptId ? this.store.getExcerpt(dialog.excerptId)?.annotationId : null;
      const note = this.querySelector<HTMLTextAreaElement>("#detail-annotation")?.value ?? "";
      if (!annotationId) return;
      const result = this.store.updateAnnotation(annotationId, note);
      this.showToast(result.message, result.ok);
      return;
    }
    if (action === "delete-excerpt-open") {
      this.openDialog({ kind: "delete-excerpt", excerptId: dialog.excerptId });
      return;
    }
    if (action === "locate-detail") {
      const excerptId = dialog.excerptId ?? "";
      this.closeDialog();
      this.locateExcerpt(excerptId);
      return;
    }
    if (action === "delete-excerpt-submit") {
      const result = this.store.deleteExcerpt(dialog.excerptId ?? "");
      this.closeDialog();
      this.showToast(result.message);
      return;
    }
    if (action === "open-inbox") {
      this.closeDialog();
      this.view = "inbox";
      this.render();
      return;
    }
    if (action === "reset-submit") {
      this.store.reset();
      this.selectedTagId = "shipping";
      this.pageNumber = this.store.state.document.pages[0]?.number ?? 12;
      this.view = "reader";
      this.closeDialog();
      this.showToast("已恢复示例资料", true);
    }
  }

  private handleKeydown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target as HTMLElement;
    if (target.closest("input, textarea, select, [contenteditable]")) return;
    if (this.dialog && event.key === "Escape") {
      this.closeDialog();
      return;
    }
    if (!this.dialog && event.key === "1") this.navigate("reader");
    if (!this.dialog && event.key === "2") this.navigate("inbox");
    if (!this.dialog && event.key === "3") this.navigate("sources");
  };
}

customElements.define("margin-app", MarginApp);
