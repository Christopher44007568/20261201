import { countReferencesByTarget, numberTargets, validateDocument } from "../engine";
import { emit, escapeHtml } from "../dom";
import type { StudioState } from "../store";
import { icon as getIcon } from "../icons";

export class DocOutline extends HTMLElement {
  private restoreSearchFocus = false;

  connectedCallback(): void {
    this.addEventListener("click", (event) => {
      const target = event.target as HTMLElement;
      const actionButton = target.closest<HTMLElement>("[data-action]");
      if (actionButton) {
        const action = actionButton.dataset.action;
        const sectionId = actionButton.dataset.id ?? "";
        if (action === "add-section") {
          emit(this, "add-section", { afterId: sectionId });
        } else if (action === "move-up") {
          emit(this, "request-move", { sectionId, direction: -1 });
        } else if (action === "move-down") {
          emit(this, "request-move", { sectionId, direction: 1 });
        } else if (action === "reset") {
          emit(this, "reset-document");
        }
        return;
      }
      const object = target.closest<HTMLElement>("[data-target-id]");
      if (object) {
        emit(this, "select-target", { targetId: object.dataset.targetId });
        return;
      }
      const item = target.closest<HTMLElement>("[data-section-id]");
      if (item) {
        emit(this, "select-section", { sectionId: item.dataset.sectionId });
      }
    });

    this.addEventListener("input", (event) => {
      const input = event.target as HTMLInputElement;
      if (input.matches("[data-outline-search]")) {
        this.restoreSearchFocus = true;
        emit(this, "search-change", { value: input.value });
      }
    });

    this.addEventListener("dragstart", (event) => {
      const item = (event.target as HTMLElement).closest<HTMLElement>(
        "[data-draggable]",
      );
      if (!item || !(event instanceof DragEvent)) return;
      item.classList.add("dragging");
      event.dataTransfer?.setData("text/plain", item.dataset.sectionId ?? "");
      if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
    });

    this.addEventListener("dragend", (event) => {
      (event.target as HTMLElement)
        .closest<HTMLElement>("[data-draggable]")
        ?.classList.remove("dragging");
      this.querySelectorAll(".drag-over").forEach((item) =>
        item.classList.remove("drag-over"),
      );
    });

    this.addEventListener("dragover", (event) => {
      const item = (event.target as HTMLElement).closest<HTMLElement>(
        "[data-draggable]",
      );
      if (!item) return;
      event.preventDefault();
      this.querySelectorAll(".drag-over").forEach((node) =>
        node.classList.remove("drag-over"),
      );
      item.classList.add("drag-over");
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    });

    this.addEventListener("drop", (event) => {
      const item = (event.target as HTMLElement).closest<HTMLElement>(
        "[data-draggable]",
      );
      if (!item || !(event instanceof DragEvent)) return;
      event.preventDefault();
      item.classList.remove("drag-over");
      const sourceId = event.dataTransfer?.getData("text/plain");
      if (sourceId) {
        emit(this, "request-reorder", {
          sourceId,
          targetId: item.dataset.sectionId,
        });
      }
    });
  }

  update(state: StudioState): void {
    const numbered = numberTargets(state.doc);
    const counts = countReferencesByTarget(state.doc);
    const report = validateDocument(state.doc);
    const riskySections = new Set(
      report.issues.flatMap((issue) =>
        issue.sources.map((source) => source.location.sectionId),
      ),
    );
    const query = state.search.trim().toLowerCase();
    const sections = state.doc.sections.filter(
      (section) =>
        !query || section.title.toLowerCase().includes(query),
    );
    const totalRefs = state.doc.references.length;
    const sectionRefs = state.doc.references.filter(
      (reference) => numbered.get(reference.targetId)?.kind === "section",
    ).length;

    this.innerHTML = `
      <div class="doc-summary">
        <div class="doc-summary-row">
          <span class="doc-code">${escapeHtml(state.doc.code)}</span>
          <span class="version-chip">${escapeHtml(state.doc.version)}</span>
        </div>
        <div class="doc-summary-title">${escapeHtml(state.doc.title)}</div>
        <div class="summary-stats">
          <div class="summary-stat"><strong>${state.doc.sections.length}</strong><span>章节</span></div>
          <div class="summary-stat"><strong>${state.doc.targets.length + state.doc.sections.length}</strong><span>引用对象</span></div>
          <div class="summary-stat"><strong>${totalRefs}</strong><span>正文引用</span></div>
        </div>
      </div>

      <section class="side-section">
        <div class="side-heading">
          <span>文档结构</span>
          <span class="side-heading-actions">
            <button class="icon-btn" data-action="add-section" title="添加章节" aria-label="添加章节">${getIcon("plus", 14)}</button>
          </span>
        </div>
        <label class="search-box">
          ${getIcon("search", 13)}
          <span class="sr-only">筛选章节</span>
          <input data-outline-search type="search" placeholder="筛选章节…" value="${escapeHtml(state.search)}" />
        </label>
        <div class="outline-list">
          ${sections
            .map((section, visibleIndex) => {
              const target = numbered.get(section.id);
              const refs = counts.get(section.id) ?? 0;
              const actualIndex = state.doc.sections.findIndex(
                (item) => item.id === section.id,
              );
              const active = section.id === state.selectedSectionId;
              return `
                <div
                  class="outline-item ${active ? "active" : ""} ${riskySections.has(section.id) ? "has-risk" : ""}"
                  data-section-id="${section.id}"
                  data-draggable="true"
                  draggable="true"
                  role="button"
                  tabindex="0"
                  aria-current="${active ? "true" : "false"}"
                >
                  <span class="drag-handle" title="拖动排序">${getIcon("grip", 12)}</span>
                  <span class="outline-num">${target?.number ?? visibleIndex + 1}</span>
                  <span class="outline-title">${escapeHtml(section.title)}</span>
                  <span class="outline-controls">
                    <button class="icon-btn" data-action="move-up" data-id="${section.id}" title="上移章节" aria-label="上移章节" ${actualIndex === 0 ? "disabled" : ""}>${getIcon("up", 12)}</button>
                    <button class="icon-btn" data-action="move-down" data-id="${section.id}" title="下移章节" aria-label="下移章节" ${actualIndex === state.doc.sections.length - 1 ? "disabled" : ""}>${getIcon("down", 12)}</button>
                  </span>
                  <span class="outline-badge">${refs > 0 ? `${refs} ${getIcon("link", 9)}` : ""}</span>
                </div>`;
            })
            .join("")}
          ${
            sections.length
              ? ""
              : `<div class="empty-state">没有匹配“${escapeHtml(state.search)}”的章节</div>`
          }
        </div>
      </section>

      <section class="side-section">
        <div class="side-heading">
          <span>引用对象</span>
          <span class="outline-badge">${sectionRefs} 章节引用</span>
        </div>
        ${(["table", "figure", "footnote"] as const)
          .map((kind) => {
            const items = state.doc.targets.filter(
              (target) => target.kind === kind,
            );
            if (!items.length) return "";
            const title =
              kind === "table" ? "表格" : kind === "figure" ? "图" : "脚注";
            return `
              <div class="object-group">
                <div class="object-group-title">
                  ${getIcon(kind, 11)}
                  <span>${title}</span>
                  <span>${items.length}</span>
                </div>
                ${items
                  .map((target) => {
                    const numberedTarget = numbered.get(target.id);
                    return `
                      <div class="object-item ${kind}" data-target-id="${target.id}" role="button" tabindex="0">
                        <span class="kind-dot"></span>
                        <span class="object-item-name">${escapeHtml(numberedTarget?.shortLabel ?? "")} ${escapeHtml(target.title)}</span>
                        <span class="object-anchor">#${numberedTarget?.anchor ?? "missing"}</span>
                      </div>`;
                  })
                  .join("")}
              </div>`;
          })
          .join("")}
      </section>

      <div class="local-note">
        ${getIcon("lock", 13)}
        <span>文档仅保存在当前浏览器。不会上传到服务器、云存储或平台账号。</span>
      </div>
      <div class="side-reset">
        <button class="btn ghost small" data-action="reset">${getIcon("refresh", 12)} 恢复示例文档</button>
      </div>
    `;

    if (this.restoreSearchFocus) {
      const input = this.querySelector<HTMLInputElement>(
        "[data-outline-search]",
      );
      input?.focus();
      input?.setSelectionRange(input.value.length, input.value.length);
      this.restoreSearchFocus = false;
    }
  }
}

customElements.define("doc-outline", DocOutline);
