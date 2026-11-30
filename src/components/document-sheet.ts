import {
  numberTargets,
  referenceViews,
  targetTitle,
} from "../engine";
import {
  emit,
  escapeHtml,
  figureSvg,
  formatTime,
} from "../dom";
import { icon } from "../icons";
import type { StudioState } from "../store";
import type { NumberedTarget, ReferenceView, Target } from "../types";

function renderChip(view: ReferenceView): string {
  const target = view.target;
  const footnote =
    target?.kind === "footnote" || view.anchor.startsWith("#fn-");
  const label =
    view.status === "missing"
      ? `缺失 · ${view.display}`
      : view.status === "stale"
        ? `待同步 · ${view.display}`
        : view.display;
  const title =
    view.status === "missing"
      ? `引用目标已删除。源位置：${view.location.sectionTitle}，第 ${view.location.paragraphIndex + 1} 段`
      : view.status === "stale"
        ? `编号已变化，链接尚未同步。目标：#${target?.anchor}`
        : target
          ? `${targetTitle(target)} · #${target.anchor} · 点击跳转`
          : "未解析的交叉引用";
  return `<a
    class="ref-chip ${footnote ? "footnote" : ""} ${view.status}"
    href="${escapeHtml(view.anchor)}"
    data-ref-id="${view.id}"
    data-target-ref="${view.targetId}"
    data-section-id="${view.sourceSectionId}"
    title="${escapeHtml(title)}"
    aria-label="${escapeHtml(title)}"
  >${escapeHtml(label)}</a>`;
}

function renderTable(target: NumberedTarget): string {
  const headers = target.data?.headers ?? [];
  const rows = target.data?.rows ?? [];
  return `
    <div class="data-table-wrap">
      <table class="data-table">
        <thead><tr>${headers.map((header) => `<th>${escapeHtml(header)}</th>`).join("")}</tr></thead>
        <tbody>
          ${rows
            .map(
              (row) =>
                `<tr>${row
                  .map(
                    (cell, index) =>
                      `<td>${index === 0 ? `<code>${escapeHtml(cell)}</code>` : escapeHtml(cell)}</td>`,
                  )
                  .join("")}</tr>`,
            )
            .join("")}
        </tbody>
      </table>
    </div>`;
}

function renderTarget(target: Target, numbered: NumberedTarget): string {
  const kindLabel =
    numbered.kind === "table"
      ? `表 ${numbered.number}`
      : numbered.kind === "figure"
        ? `图 ${numbered.number}`
        : `脚注 ${numbered.number}`;
  const body =
    numbered.kind === "table"
      ? renderTable(numbered)
      : numbered.kind === "figure"
        ? `<div class="figure-card">
            <div class="figure-visual">${figureSvg(target.id)}</div>
            <p class="figure-caption">${escapeHtml(target.data?.caption ?? "")}</p>
          </div>`
        : `<div class="footnote-marker-row">
            <span class="footnote-index">${numbered.number}</span>
            <span>${escapeHtml(target.data?.note ?? "")}</span>
          </div>`;
  return `
    <div
      class="target-block"
      id="${numbered.anchor}"
      data-target-id="${target.id}"
      data-target-kind="${target.kind}"
    >
      <div class="target-label-row">
        <span class="target-kind-icon ${target.kind}">${icon(target.kind, 11)}</span>
        <span>${kindLabel}</span>
        <strong>${escapeHtml(target.title)}</strong>
        <span class="target-id">#${numbered.anchor}</span>
        <button class="target-delete" data-delete-target="${target.id}" title="删除${kindLabel}" aria-label="删除${kindLabel}">${icon("trash", 12)}</button>
      </div>
      ${body}
    </div>`;
}

function renderSection(
  state: StudioState,
  sectionIndex: number,
  numbered: Map<string, NumberedTarget>,
  viewsById: Map<string, ReferenceView>,
): string {
  const section = state.doc.sections[sectionIndex];
  const target = numbered.get(section.id);
  const selected = state.selectedSectionId === section.id;
  const ownedTargets = state.doc.targets.filter(
    (item) => item.sectionId === section.id,
  );
  const paragraphs = section.paragraphs
    .map((paragraph) => {
      const editable = paragraph.parts.every((part) => part.type === "text");
      return `
        <p class="section-paragraph ${editable ? "is-editable" : ""}" data-paragraph-id="${paragraph.id}" ${editable ? `contenteditable="true" spellcheck="false" data-edit-paragraph data-section-id="${section.id}" title="点击编辑段落"` : ""}>
          ${paragraph.parts
            .map((part) => {
              if (part.type === "text") {
                return `<span class="text-body">${escapeHtml(part.text)}</span>`;
              }
              const view = viewsById.get(part.refId);
              return view ? renderChip(view) : "";
            })
            .join("")}
        </p>`;
    })
    .join("");
  const targetBlocks = ownedTargets
    .map((item) => {
      const numberedTarget = numbered.get(item.id);
      return numberedTarget ? renderTarget(item, numberedTarget) : "";
    })
    .join("");

  return `
    <article
      class="document-section ${selected ? "selected" : ""}"
      id="${target?.anchor ?? `missing-${section.id}`}"
      data-section-id="${section.id}"
      data-section-index="${sectionIndex}"
    >
      <div class="section-heading-row">
        <span class="section-number">${target?.number ?? sectionIndex + 1}</span>
        <h2 class="section-title" contenteditable="true" spellcheck="false" data-edit-section-title data-section-id="${section.id}" title="点击编辑章节标题">${escapeHtml(section.title)}</h2>
        <div class="section-actions">
          <button class="icon-btn" data-action="add-ref" data-id="${section.id}" title="插入交叉引用" aria-label="插入交叉引用">${icon("link", 13)}</button>
          <button class="icon-btn" data-action="section-up" data-id="${section.id}" title="上移章节" aria-label="上移章节" ${sectionIndex === 0 ? "disabled" : ""}>${icon("up", 13)}</button>
          <button class="icon-btn" data-action="section-down" data-id="${section.id}" title="下移章节" aria-label="下移章节" ${sectionIndex === state.doc.sections.length - 1 ? "disabled" : ""}>${icon("down", 13)}</button>
          <button class="icon-btn danger" data-action="delete-section" data-id="${section.id}" title="删除章节" aria-label="删除章节">${icon("trash", 13)}</button>
        </div>
      </div>
      <div class="section-content">
        ${paragraphs}
        ${targetBlocks}
        <div class="inline-tools">
          <button class="inline-tool-btn" data-action="add-ref" data-id="${section.id}">${icon("plus", 10)} 插入引用</button>
          <button class="inline-tool-btn" data-action="show-targets" data-id="${section.id}">${icon("target", 10)} 本章对象 ${ownedTargets.length}</button>
        </div>
      </div>
      ${sectionIndex < state.doc.sections.length - 1 ? '<div class="section-divider"></div>' : ""}
    </article>`;
}

export class DocumentSheet extends HTMLElement {
  connectedCallback(): void {
    this.addEventListener("click", (event) => {
      const target = event.target as HTMLElement;
      const actionButton = target.closest<HTMLElement>("[data-action]");
      if (actionButton) {
        const action = actionButton.dataset.action;
        const sectionId = actionButton.dataset.id ?? "";
        if (action === "add-ref") {
          emit(this, "open-picker", { sectionId });
        } else if (action === "section-up") {
          emit(this, "request-move", { sectionId, direction: -1 });
        } else if (action === "section-down") {
          emit(this, "request-move", { sectionId, direction: 1 });
        } else if (action === "delete-section") {
          emit(this, "delete-section", { sectionId });
        } else if (action === "show-targets") {
          emit(this, "select-section", { sectionId });
        } else if (action === "preview-current") {
          emit(this, "open-renumber");
        }
        return;
      }
      const deleteButton = target.closest<HTMLElement>("[data-delete-target]");
      if (deleteButton) {
        emit(this, "delete-target", {
          targetId: deleteButton.dataset.deleteTarget,
        });
        return;
      }
      const chip = target.closest<HTMLElement>("[data-ref-id]");
      if (chip) {
        event.preventDefault();
        emit(this, "open-reference", {
          refId: chip.dataset.refId,
          targetId: chip.dataset.targetRef,
        });
        return;
      }
      if (target.closest('[contenteditable="true"]')) return;
      const section = target.closest<HTMLElement>("[data-section-id]");
      if (section?.dataset.sectionId) {
        emit(this, "select-section", {
          sectionId: section.dataset.sectionId,
        });
      }
    });

    this.addEventListener(
      "blur",
      (event) => {
        const target = event.target as HTMLElement;
        if (target.matches("[data-edit-doc-title]")) {
          emit(this, "rename-document", { title: target.textContent ?? "" });
        } else if (target.matches("[data-edit-section-title]")) {
          emit(this, "rename-section", {
            sectionId: target.dataset.sectionId,
            title: target.textContent ?? "",
          });
        } else if (target.matches("[data-edit-paragraph]")) {
          emit(this, "update-paragraph", {
            sectionId: target.dataset.sectionId,
            paragraphId: target.dataset.paragraphId,
            text: target.textContent ?? "",
          });
        }
      },
      true,
    );

    this.addEventListener("keydown", (event) => {
      const target = event.target as HTMLElement;
      if (
        event.key === "Enter" &&
        target.matches("[data-edit-doc-title], [data-edit-section-title]")
      ) {
        event.preventDefault();
        target.blur();
      }
    });
  }

  update(state: StudioState): void {
    const numbered = numberTargets(state.doc);
    const views = referenceViews(state.doc);
    const viewsById = new Map(views.map((view) => [view.id, view]));
    const scrollTop = this.querySelector(".editor-scroll")?.scrollTop ?? 0;
    const savedAt = formatTime(state.doc.lastSavedAt);

    this.innerHTML = `
      <div class="editor-toolbar">
        <div class="editor-mode">${icon("file", 13)} 正文编辑 <span class="mode-badge">LOCAL</span></div>
        <span class="topbar-divider"></span>
        <div class="toolbar-meta">${icon("clock", 11)} 本地保存于 ${savedAt}</div>
        <div class="editor-toolbar-spacer"></div>
        <div class="toolbar-meta">${icon("link", 11)} ${state.doc.references.length} 处引用</div>
        <button class="btn ghost small" data-action="preview-current">${icon("refresh", 12)} 编号检查</button>
      </div>
      <div class="editor-scroll">
        <div class="paper-wrap">
          <main class="paper" aria-label="技术标准正文">
            <div class="paper-kicker">
              <div class="standard-label">TECHNICAL STANDARD</div>
              <div class="paper-code">${escapeHtml(state.doc.code)}</div>
            </div>
            <h1 class="paper-title" contenteditable="true" spellcheck="false" data-edit-doc-title title="点击编辑文档标题">${escapeHtml(state.doc.title)}</h1>
            <p class="paper-subtitle">INDUSTRIAL DATA EXCHANGE INTERFACE — SPECIFICATION</p>
            <div class="paper-meta">
              <span class="meta-item">${icon("layers", 11)} 版本 <strong>${escapeHtml(state.doc.version)}</strong></span>
              <span class="meta-item">${icon("file", 11)} 状态 <strong>${state.doc.status === "published" ? "已发布" : "工作草稿"}</strong></span>
              <span class="meta-item">${icon("clock", 11)} 自动保存 <strong>${savedAt}</strong></span>
              <span class="meta-item">${icon("link", 11)} 已识别 <strong>${state.doc.references.length} 处交叉引用</strong></span>
            </div>
            <div class="abstract">
              <span class="abstract-label">摘要 / ABSTRACT</span>
              ${escapeHtml(state.doc.abstract)}
            </div>
            ${
              state.doc.sections.length
                ? state.doc.sections
                    .map((_, index) =>
                      renderSection(state, index, numbered, viewsById),
                    )
                    .join("")
                : `<div class="empty-sections">${icon("file", 28)}<p>文档中还没有章节，请从左侧添加。</p></div>`
            }
            <footer class="paper-footer">
              <span>${escapeHtml(state.doc.code)} · ${escapeHtml(state.doc.title)}</span>
              <code>${state.doc.status === "published" ? "RELEASED" : "DRAFT / LOCAL ONLY"}</code>
            </footer>
          </main>
        </div>
      </div>
    `;

    const scroller = this.querySelector<HTMLElement>(".editor-scroll");
    if (scroller) scroller.scrollTop = scrollTop;
  }
}

customElements.define("document-sheet", DocumentSheet);
