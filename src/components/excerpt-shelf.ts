import { icon } from "../icons";
import { excerptCard } from "../render-utils";
import type { Workspace } from "../types";
import { descendantsOf, escapeHtml, tagPath } from "../utils";

export type ShelfFilter = "all" | "page" | "issue";

export interface ShelfModel {
  workspace: Workspace;
  selectedTagId: string | null;
  pageNumber: number;
  filter: ShelfFilter;
  activeExcerptId: string | null;
}

export class ExcerptShelf extends HTMLElement {
  private model: ShelfModel | null = null;

  connectedCallback(): void {
    this.addEventListener("click", this.handleClick);
  }

  disconnectedCallback(): void {
    this.removeEventListener("click", this.handleClick);
  }

  setData(model: ShelfModel): void {
    this.model = model;
    this.render();
  }

  private emit(name: string, detail: Record<string, unknown> = {}): void {
    this.dispatchEvent(new CustomEvent(name, { bubbles: true, detail }));
  }

  private handleClick = (event: Event): void => {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-action]");
    if (!target) return;
    const action = target.dataset.action;
    if (action === "locate") this.emit("excerpt-locate", { excerptId: target.dataset.excerptId });
    if (action === "open") this.emit("excerpt-open", { excerptId: target.dataset.excerptId });
    if (action === "clear-tag") this.emit("tag-clear");
    if (action === "filter") this.emit("filter-change", { filter: target.dataset.filter });
  };

  private render(): void {
    if (!this.model) return;
    const { workspace, selectedTagId, pageNumber, filter, activeExcerptId } = this.model;
    const selectedTag = workspace.tags.find((tag) => tag.id === selectedTagId);
    const descendantIds = selectedTag
      ? new Set(descendantsOf(workspace.tags, selectedTag.id).map((tag) => tag.id))
      : new Set<string>();
    let excerpts = selectedTag
      ? workspace.excerpts.filter(
          (excerpt) => excerpt.tagIds.includes(selectedTag.id) || excerpt.tagIds.some((id) => descendantIds.has(id))
        )
      : [...workspace.excerpts];
    excerpts = excerpts
      .filter((excerpt) => (filter === "page" ? excerpt.page === pageNumber : true))
      .filter((excerpt) =>
        filter === "issue" ? excerpt.anchorStatus === "invalid" || excerpt.tagIds.length === 0 : true
      )
      .sort((a, b) => b.sourcePage - a.sourcePage || a.start - b.start);
    const direct = selectedTag
      ? workspace.excerpts.filter((excerpt) => excerpt.tagIds.includes(selectedTag.id)).length
      : workspace.excerpts.length;
    const path = selectedTag ? tagPath(workspace.tags, selectedTag.id) : [];

    this.innerHTML = `
      <section class="shelf-panel">
        <header class="shelf-header">
          <div class="shelf-eyebrow">
            <span>${icon("layers", 14)} 摘录夹</span>
            <span>${excerpts.length} 条可见</span>
          </div>
          ${
            selectedTag
              ? `<div class="shelf-title-row">
                  <h2>${escapeHtml(selectedTag.name)}</h2>
                  <button class="text-icon-button" data-action="clear-tag" title="查看全部摘录">${icon("close", 14)}</button>
                </div>
                <p class="shelf-path">${path
                  .slice(0, -1)
                  .map((tag) => escapeHtml(tag.name))
                  .join(" / ") || "顶级标签"} <span>直属 ${direct} 条 · 含子标签</span></p>`
              : `<div class="shelf-title-row"><h2>全部摘录</h2></div>
                <p class="shelf-path">跨 ${workspace.document.pages.length} 页 · 本地保存</p>`
          }
          <div class="shelf-filters" role="tablist">
            <button class="${filter === "all" ? "is-active" : ""}" data-action="filter" data-filter="all">全部</button>
            <button class="${filter === "page" ? "is-active" : ""}" data-action="filter" data-filter="page">本页</button>
            <button class="${filter === "issue" ? "is-active" : ""}" data-action="filter" data-filter="issue">待处理</button>
          </div>
        </header>
        <div class="shelf-list">
          ${
            excerpts.length
              ? excerpts
                  .map((excerpt) =>
                    excerptCard(excerpt, workspace, {
                      active: activeExcerptId === excerpt.id
                    })
                  )
                  .join("")
              : `<div class="shelf-empty">
                  ${icon("quote", 28)}
                  <strong>这里还没有摘录</strong>
                  <span>${filter === "page" ? "当前页暂无匹配内容" : "选择其他标签或筛选条件"}</span>
                </div>`
          }
        </div>
        <footer class="shelf-footer">
          <span>${icon("database", 13)} 已保存至本机</span>
          <span>${workspace.excerpts.length} 条摘录</span>
        </footer>
      </section>
    `;
  }
}

customElements.define("excerpt-shelf", ExcerptShelf);
