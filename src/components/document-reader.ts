import { icon } from "../icons";
import type { Excerpt, ExcerptDraft, Workspace } from "../types";
import { escapeHtml, tagMap } from "../utils";

export interface ReaderModel {
  workspace: Workspace;
  pageNumber: number;
  focusExcerptId: string | null;
}

export class DocumentReader extends HTMLElement {
  private model: ReaderModel | null = null;
  private pendingDraft: ExcerptDraft | null = null;

  connectedCallback(): void {
    this.addEventListener("click", this.handleClick);
    this.addEventListener("mouseup", this.handleMouseUp);
    this.addEventListener("mousedown", this.handleMouseDown);
  }

  disconnectedCallback(): void {
    this.removeEventListener("click", this.handleClick);
    this.removeEventListener("mouseup", this.handleMouseUp);
    this.removeEventListener("mousedown", this.handleMouseDown);
  }

  setData(model: ReaderModel): void {
    this.model = model;
    this.render();
    if (model.focusExcerptId) {
      requestAnimationFrame(() => {
        const focused = [...this.querySelectorAll<HTMLElement>("[data-focus-excerpts]")].find((element) => {
          return element.dataset.focusExcerpts?.split(" ").includes(model.focusExcerptId ?? "");
        });
        focused?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    }
  }

  private emit(name: string, detail: unknown = {}): void {
    this.dispatchEvent(new CustomEvent(name, { bubbles: true, detail }));
  }

  private handleClick = (event: Event): void => {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-action]");
    if (!target) return;
    const action = target.dataset.action;
    if (action === "page-prev") this.emit("page-change", { delta: -1 });
    if (action === "page-next") this.emit("page-change", { delta: 1 });
    if (action === "edit-page") this.emit("edit-page");
    if (action === "open-excerpt") this.emit("excerpt-open", { excerptId: target.dataset.excerptId });
    if (action === "save-selection" && this.pendingDraft) {
      this.emit("excerpt-create", this.pendingDraft);
      this.pendingDraft = null;
      window.getSelection()?.removeAllRanges();
      this.hideSelectionToolbar();
    }
  };

  private handleMouseDown = (event: Event): void => {
    if (!(event.target as HTMLElement).closest(".selection-toolbar")) {
      this.hideSelectionToolbar();
    }
  };

  private handleMouseUp = (event: Event): void => {
    if ((event.target as HTMLElement).closest("button, .selection-toolbar")) return;
    window.setTimeout(() => this.captureSelection(), 10);
  };

  private captureSelection(): void {
    if (!this.model) return;
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;
    const range = selection.getRangeAt(0);
    const startNode = range.startContainer.nodeType === Node.TEXT_NODE
      ? range.startContainer.parentElement
      : (range.startContainer as HTMLElement);
    const endNode = range.endContainer.nodeType === Node.TEXT_NODE
      ? range.endContainer.parentElement
      : (range.endContainer as HTMLElement);
    const startParagraph = startNode?.closest<HTMLElement>("[data-paragraph]");
    const endParagraph = endNode?.closest<HTMLElement>("[data-paragraph]");
    if (!startParagraph || startParagraph !== endParagraph || !this.contains(startParagraph)) return;
    const text = startParagraph.textContent ?? "";
    const preRange = document.createRange();
    preRange.selectNodeContents(startParagraph);
    preRange.setEnd(range.startContainer, range.startOffset);
    const rawStart = preRange.toString().length;
    const rawEnd = rawStart + range.toString().length;
    const quote = text.slice(rawStart, rawEnd);
    if (quote.trim().length < 2) return;
    const paragraph = Number(startParagraph.dataset.paragraph);
    const page = Number(startParagraph.dataset.page);
    this.pendingDraft = {
      page,
      paragraph,
      start: rawStart,
      end: rawEnd,
      quote,
      contextBefore: text.slice(Math.max(0, rawStart - 20), rawStart),
      contextAfter: text.slice(rawEnd, rawEnd + 20),
      sourcePage: page
    };
    this.showSelectionToolbar(range, quote);
  }

  private showSelectionToolbar(range: Range, quote: string): void {
    const toolbar = this.querySelector<HTMLElement>(".selection-toolbar");
    if (!toolbar) return;
    const rect = range.getBoundingClientRect();
    toolbar.style.left = `${Math.min(window.innerWidth - 180, Math.max(180, rect.left + rect.width / 2))}px`;
    toolbar.style.top = `${Math.min(window.innerHeight - 80, rect.bottom + 10)}px`;
    const preview = toolbar.querySelector<HTMLElement>(".selection-preview");
    if (preview) preview.textContent = quote.length > 24 ? `${quote.slice(0, 24)}…` : quote;
    toolbar.classList.add("is-visible");
  }

  private hideSelectionToolbar(): void {
    this.querySelector(".selection-toolbar")?.classList.remove("is-visible");
  }

  private renderParagraph(text: string, paragraph: number, page: number, excerpts: Excerpt[]): string {
    if (!this.model) return escapeHtml(text);
    const matching = excerpts
      .filter(
        (excerpt) =>
          excerpt.anchorStatus === "ok" &&
          excerpt.page === page &&
          excerpt.paragraph === paragraph &&
          excerpt.start >= 0 &&
          excerpt.end <= text.length
      )
      .sort((a, b) => a.start - b.start || a.end - b.end);
    if (!matching.length) return escapeHtml(text);
    const boundaries = new Set<number>([0, text.length]);
    matching.forEach((excerpt) => {
      boundaries.add(excerpt.start);
      boundaries.add(excerpt.end);
    });
    const points = [...boundaries].sort((a, b) => a - b);
    const map = tagMap(this.model.workspace.tags);
    let html = "";
    for (let index = 0; index < points.length - 1; index += 1) {
      const start = points[index];
      const end = points[index + 1];
      const chunk = escapeHtml(text.slice(start, end));
      const active = matching.filter((excerpt) => excerpt.start < end && excerpt.end > start);
      if (!active.length) {
        html += chunk;
        continue;
      }
      const first = active[0];
      const color = first.tagIds.map((id) => map.get(id)?.color).find(Boolean) ?? "#3d6b5d";
      const names = active
        .map((excerpt) => excerpt.tagIds.map((id) => map.get(id)?.name).filter(Boolean).join(" / ") || "未归类")
        .join("；");
      html += `<mark class="doc-mark ${active.length > 1 ? "is-overlap" : ""}"
        data-action="open-excerpt" data-excerpt-id="${first.id}"
        data-focus-excerpts="${active.map((excerpt) => excerpt.id).join(" ")}"
        style="--mark-color:${color}" title="${escapeHtml(`${active.length} 条摘录 · ${names}`)}">${chunk}</mark>`;
    }
    return html;
  }

  private render(): void {
    if (!this.model) return;
    const { workspace, pageNumber } = this.model;
    const pageIndex = workspace.document.pages.findIndex((page) => page.number === pageNumber);
    const page = workspace.document.pages[pageIndex] ?? workspace.document.pages[0];
    if (!page) {
      this.innerHTML = `<div class="reader-empty">正文尚未载入</div>`;
      return;
    }
    const pageExcerpts = workspace.excerpts.filter(
      (excerpt) => excerpt.page === page.number && excerpt.anchorStatus === "ok"
    );
    const annotations = pageExcerpts
      .map((excerpt) => workspace.annotations.find((note) => note.id === excerpt.annotationId))
      .filter((note, index, list) => note && list.findIndex((item) => item?.id === note.id) === index);
    const total = workspace.document.pages.length;
    const progress = Math.round(((pageIndex + 1) / total) * 100);
    this.innerHTML = `
      <section class="reader-panel">
        <div class="reader-toolbar">
          <div class="reader-page-controls">
            <button class="icon-button" data-action="page-prev" ${pageIndex === 0 ? "disabled" : ""} aria-label="上一页">${icon("left", 17)}</button>
            <span class="page-indicator">第 ${page.number} 页 <small>/ ${workspace.document.pages.at(-1)?.number ?? page.number}</small></span>
            <button class="icon-button" data-action="page-next" ${pageIndex === total - 1 ? "disabled" : ""} aria-label="下一页">${icon("right", 17)}</button>
          </div>
          <div class="reader-progress" title="阅读进度"><span style="width:${progress}%"></span></div>
          <button class="quiet-button" data-action="edit-page">${icon("edit", 15)} 编辑本页</button>
        </div>
        <div class="paper-scroll">
          <article class="paper">
            <div class="paper-folio"><span>${escapeHtml(page.chapter.split("·")[0].trim())}</span><span>${String(page.number).padStart(2, "0")}</span></div>
            <p class="chapter-label">${escapeHtml(page.chapter)}</p>
            <h1>${escapeHtml(workspace.document.title)}</h1>
            <p class="paper-deck">${escapeHtml(workspace.document.subtitle)}</p>
            <div class="paper-rule"><span>选中文句即可摘录 · 重叠选区分别保留</span></div>
            <div class="prose">
              ${page.paragraphs
                .map(
                  (text, paragraph) =>
                    `<p data-page="${page.number}" data-paragraph="${paragraph}">${this.renderParagraph(
                      text,
                      paragraph,
                      page.number,
                      pageExcerpts
                    )}</p>`
                )
                .join("")}
            </div>
            ${
              annotations.length
                ? `<aside class="page-notes">
                    <span class="page-notes-label">本页批注</span>
                    ${annotations
                      .map(
                        (note) =>
                          `<span class="inline-note">${escapeHtml(note?.label ?? "")}<b>${escapeHtml(note?.note ?? "")}</b></span>`
                      )
                      .join("")}
                  </aside>`
                : ""
            }
            <div class="paper-end">
              <span>${escapeHtml(workspace.document.author)}</span>
              <span>${escapeHtml(workspace.document.edition)}</span>
            </div>
          </article>
        </div>
        <div class="reader-foot">
          <span>${icon("quote", 14)} 本页 ${pageExcerpts.length} 条摘录</span>
          <span>选择文字后可添加批注引用</span>
        </div>
        <div class="selection-toolbar" role="dialog" aria-label="摘录选区">
          <span class="selection-preview"></span>
          <button data-action="save-selection">${icon("plus", 14)} 摘录</button>
        </div>
      </section>
    `;
  }
}

customElements.define("document-reader", DocumentReader);
