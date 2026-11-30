import "./components/outline";
import "./components/document-sheet";
import "./components/inspector";
import "./components/renumber-dialog";
import "./components/reference-picker";
import "./components/publish-dialog";
import { validateDocument } from "./engine";
import { escapeHtml } from "./dom";
import { icon } from "./icons";
import { StudioStore, type StudioState } from "./store";
import { DocOutline } from "./components/outline";
import { DocumentSheet } from "./components/document-sheet";
import { ReferenceInspector } from "./components/inspector";
import { RenumberDialog } from "./components/renumber-dialog";
import { ReferencePicker } from "./components/reference-picker";
import { PublishDialog } from "./components/publish-dialog";

export class CrossrefApp extends HTMLElement {
  private store = new StudioStore();
  private unsubscribe?: () => void;

  connectedCallback(): void {
    this.innerHTML = `
      <div class="app-shell">
        <header class="topbar" data-topbar></header>
        <div class="workspace">
          <aside class="sidebar"><doc-outline></doc-outline></aside>
          <section class="editor-column"><document-sheet></document-sheet></section>
          <aside class="inspector"><reference-inspector></reference-inspector></aside>
        </div>
      </div>
      <div data-dialogs></div>
      <div class="toast-stack" data-toast></div>
    `;
    this.bindEvents();
    this.unsubscribe = this.store.subscribe((state) => this.render(state));
  }

  disconnectedCallback(): void {
    this.unsubscribe?.();
  }

  private bindEvents(): void {
    this.addEventListener("click", (event) => {
      const target = event.target as HTMLElement;
      const action = target.closest<HTMLElement>("[data-root-action]");
      if (action) {
        const name = action.dataset.rootAction;
        if (name === "undo") this.store.undo();
        if (name === "export") this.store.exportDocument();
        if (name === "publish") this.store.openPublish();
        if (name === "toast-dismiss") this.store.dismissToast();
        if (name === "toast-action") {
          this.store.state.toast?.action?.();
          this.store.dismissToast();
        }
      }
    });

    this.addEventListener("select-section", (event) => {
      const { sectionId } = (event as CustomEvent).detail;
      this.store.setSelectedSection(sectionId);
      document
        .querySelector(
          `.document-section[data-section-id="${CSS.escape(sectionId)}"]`,
        )
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    this.addEventListener("select-target", (event) => {
      const { targetId } = (event as CustomEvent).detail;
      this.store.scrollToTarget(targetId);
    });
    this.addEventListener("request-move", (event) => {
      const { sectionId, direction } = (event as CustomEvent).detail;
      this.store.moveSection(sectionId, direction);
    });
    this.addEventListener("request-reorder", (event) => {
      const { sourceId, targetId } = (event as CustomEvent).detail;
      this.store.dropSection(sourceId, targetId);
    });
    this.addEventListener("add-section", (event) => {
      const { afterId } = (event as CustomEvent).detail;
      this.store.addSection(afterId);
    });
    this.addEventListener("reset-document", () => this.store.resetDemo());
    this.addEventListener("search-change", (event) => {
      this.store.setSearch((event as CustomEvent).detail.value);
    });
    this.addEventListener("rename-document", (event) => {
      this.store.renameDocumentTitle((event as CustomEvent).detail.title);
    });
    this.addEventListener("rename-section", (event) => {
      const { sectionId, title } = (event as CustomEvent).detail;
      this.store.renameSection(sectionId, title);
    });
    this.addEventListener("update-paragraph", (event) => {
      const { sectionId, paragraphId, text } = (event as CustomEvent).detail;
      this.store.updateParagraphText(sectionId, paragraphId, text);
    });
    this.addEventListener("open-picker", (event) => {
      this.store.openPicker((event as CustomEvent).detail.sectionId);
    });
    this.addEventListener("delete-section", (event) => {
      this.store.deleteSection((event as CustomEvent).detail.sectionId);
    });
    this.addEventListener("delete-target", (event) => {
      this.store.deleteTarget((event as CustomEvent).detail.targetId);
    });
    this.addEventListener("open-reference", (event) => {
      const { refId, targetId } = (event as CustomEvent).detail;
      const numbered = new Set(
        validateDocument(this.store.state.doc)
          ? this.store.state.doc.targets.map((target) => target.id)
          : [],
      );
      const sectionIds = new Set(
        this.store.state.doc.sections.map((section) => section.id),
      );
      if (numbered.has(targetId) || sectionIds.has(targetId)) {
        this.store.scrollToTarget(targetId);
      } else {
        this.store.setInspectorTab("issues");
        const view = this.store.state.doc.references.find(
          (reference) => reference.id === refId,
        );
        if (view) this.store.locate(view.sourceSectionId, refId);
      }
    });
    this.addEventListener("tab-change", (event) => {
      this.store.setInspectorTab((event as CustomEvent).detail.tab);
    });
    this.addEventListener("open-publish", () => this.store.openPublish());
    this.addEventListener("open-renumber", () =>
      this.store.openRenumberPreview(),
    );
    this.addEventListener("recheck", () => {
      const report = validateDocument(this.store.state.doc);
      this.store.showToast(
        report.issues.length
          ? `检查完成：发现 ${report.issues.length} 项阻断问题`
          : "检查完成：全部引用有效且已同步",
        report.issues.length ? "warn" : "success",
      );
    });
    this.addEventListener("cancel-preview", () =>
      this.store.closeRenumberPreview(),
    );
    this.addEventListener("toggle-preview-ref", (event) => {
      const { refId } = (event as CustomEvent).detail;
      this.store.togglePreviewReference(refId);
    });
    this.addEventListener("toggle-all-preview-refs", (event) => {
      this.store.toggleAllPreviewReferences(
        (event as CustomEvent).detail.selected,
      );
    });
    this.addEventListener("apply-preview", () => this.store.applyPreview());
    this.addEventListener("close-picker", () => this.store.closePicker());
    this.addEventListener("choose-picker-target", (event) => {
      this.store.choosePickerTarget((event as CustomEvent).detail.targetId);
    });
    this.addEventListener("confirm-picker", () => this.store.confirmPicker());
    this.addEventListener("close-publish", () => this.store.closePublish());
    this.addEventListener("confirm-publish", () => this.store.confirmPublish());
    this.addEventListener("export-document", () =>
      this.store.exportDocument(),
    );
    this.addEventListener("locate", (event) => {
      const { sectionId, refId } = (event as CustomEvent).detail;
      this.store.locate(sectionId, refId);
    });
  }

  private render(state: StudioState): void {
    this.renderTopbar(state);
    (this.querySelector("doc-outline") as DocOutline | null)?.update(state);
    (this.querySelector("document-sheet") as DocumentSheet | null)?.update(
      state,
    );
    (
      this.querySelector("reference-inspector") as ReferenceInspector | null
    )?.update(state);
    (
      this.querySelector("renumber-dialog") as RenumberDialog | null
    )?.update(state);
    (
      this.querySelector("reference-picker") as ReferencePicker | null
    )?.update(state);
    (this.querySelector("publish-dialog") as PublishDialog | null)?.update(
      state,
    );
    this.renderDialogs(state);
    this.renderToast(state);
  }

  private renderTopbar(state: StudioState): void {
    const topbar = this.querySelector<HTMLElement>("[data-topbar]");
    if (!topbar) return;
    const published = state.doc.status === "published";
    topbar.innerHTML = `
      <div class="brand">
        <div class="brand-mark">${icon("link", 19)}</div>
        <div class="brand-copy">
          <strong>CrossRef Studio</strong>
          <span>STANDARDS WORKSPACE</span>
        </div>
      </div>
      <span class="topbar-divider"></span>
      <div class="doc-context">
        <div class="doc-context-top">
          <span>技术标准</span><span class="dot"></span><span>${escapeHtml(state.doc.code)}</span><span class="dot"></span><span>${published ? "已发布" : "工作草稿"}</span>
        </div>
        <div class="doc-context-title"><span class="status-dot ${published ? "published" : ""}"></span>${escapeHtml(state.doc.title)}</div>
      </div>
      <div class="top-actions">
        <span class="save-state">${icon("save", 12)} 本地已保存</span>
        <button class="icon-btn" data-root-action="undo" title="撤销上一步" aria-label="撤销上一步" ${state.canUndo ? "" : "disabled"}>${icon("undo", 15)}</button>
        <button class="btn" data-root-action="export">${icon("download", 13)} 导出</button>
        <button class="btn primary" data-root-action="publish">${icon("send", 13)} ${published ? "查看发布状态" : "发布校验"}</button>
      </div>`;
  }

  private renderDialogs(state: StudioState): void {
    const container = this.querySelector<HTMLElement>("[data-dialogs]");
    if (!container) return;
    container.innerHTML = `
      <renumber-dialog></renumber-dialog>
      <reference-picker></reference-picker>
      <publish-dialog></publish-dialog>
    `;
    (
      container.querySelector("renumber-dialog") as RenumberDialog | null
    )?.update(state);
    (
      container.querySelector("reference-picker") as ReferencePicker | null
    )?.update(state);
    (container.querySelector("publish-dialog") as PublishDialog | null)?.update(
      state,
    );
  }

  private renderToast(state: StudioState): void {
    const container = this.querySelector<HTMLElement>("[data-toast]");
    if (!container) return;
    const toast = state.toast;
    if (!toast) {
      container.innerHTML = "";
      return;
    }
    container.innerHTML = `
      <div class="toast ${toast.tone}" role="status">
        <span class="toast-icon">${icon(toast.tone === "warn" ? "alert" : "checkCircle", 14)}</span>
        <span>${escapeHtml(toast.message)}</span>
        ${toast.actionLabel ? `<button class="toast-action" data-root-action="toast-action">${escapeHtml(toast.actionLabel)}</button>` : ""}
        <button class="toast-close" data-root-action="toast-dismiss" aria-label="关闭提示">${icon("close", 12)}</button>
      </div>`;
  }
}

customElements.define("crossref-app", CrossrefApp);
