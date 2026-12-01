import { icon } from "../icons";
import { excerptCard } from "../render-utils";
import type { Workspace } from "../types";
import { escapeHtml } from "../utils";

export class SourceView extends HTMLElement {
  private model: Workspace | null = null;

  connectedCallback(): void {
    this.addEventListener("click", this.handleClick);
  }

  disconnectedCallback(): void {
    this.removeEventListener("click", this.handleClick);
  }

  setData(workspace: Workspace): void {
    this.model = workspace;
    this.render();
  }

  private handleClick = (event: Event): void => {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-action]");
    if (!target) return;
    if (target.dataset.action === "locate") {
      this.dispatchEvent(
        new CustomEvent("excerpt-locate", {
          bubbles: true,
          detail: { excerptId: target.dataset.excerptId }
        })
      );
    }
    if (target.dataset.action === "open") {
      this.dispatchEvent(
        new CustomEvent("excerpt-open", {
          bubbles: true,
          detail: { excerptId: target.dataset.excerptId }
        })
      );
    }
    if (target.dataset.action === "back-reader") {
      this.dispatchEvent(new CustomEvent("view-change", { bubbles: true, detail: { view: "reader" } }));
    }
  };

  private render(): void {
    if (!this.model) return;
    const pages = this.model.document.pages;
    this.innerHTML = `
      <div class="sources-page">
        <header class="page-heading">
          <div>
            <span class="eyebrow">SOURCE INDEX / 来源索引</span>
            <h1>每条摘录，都能回到原页。</h1>
            <p>按正文页码查看摘录密度、批注引用与锚点状态。来源页码不会因正文编辑而改写。</p>
          </div>
          <button class="quiet-button" data-action="back-reader">${icon("book", 16)} 返回阅读台</button>
        </header>
        <div class="source-index">
          ${pages
            .map((page) => {
              const excerpts = this.model?.excerpts.filter((excerpt) => excerpt.sourcePage === page.number) ?? [];
              return `
                <section class="source-page-row ${excerpts.length ? "" : "is-empty"}">
                  <div class="source-number">
                    <span>PAGE</span>
                    <strong>${String(page.number).padStart(2, "0")}</strong>
                    <i>${excerpts.length} 条</i>
                  </div>
                  <div class="source-content">
                    <span class="source-chapter">${escapeHtml(page.chapter)}</span>
                    <p>${escapeHtml(page.paragraphs[0] ?? "")}</p>
                    ${
                      excerpts.length
                        ? `<div class="source-excerpts">${excerpts
                            .slice(0, 3)
                            .map((excerpt) => excerptCard(excerpt, this.model as Workspace, { compact: true }))
                            .join("")}</div>`
                        : `<span class="source-no-excerpt">此页尚无摘录</span>`
                    }
                  </div>
                </section>
              `;
            })
            .join("")}
        </div>
      </div>
    `;
  }
}

customElements.define("source-view", SourceView);
