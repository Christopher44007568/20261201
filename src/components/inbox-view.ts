import { icon } from "../icons";
import { excerptCard, tagOptions } from "../render-utils";
import type { Excerpt, Workspace } from "../types";
import { escapeHtml } from "../utils";

export interface InboxModel {
  workspace: Workspace;
  currentPage: number;
}

export class InboxView extends HTMLElement {
  private model: InboxModel | null = null;

  connectedCallback(): void {
    this.addEventListener("click", this.handleClick);
  }

  disconnectedCallback(): void {
    this.removeEventListener("click", this.handleClick);
  }

  setData(model: InboxModel): void {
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
    if (action === "back-reader") this.emit("view-change", { view: "reader" });
    if (action === "assign") {
      const excerptId = target.dataset.excerptId ?? "";
      const select = this.querySelector<HTMLSelectElement>(`[data-queue-select="${excerptId}"]`);
      this.emit("excerpt-assign", { excerptId, tagId: select?.value ?? "" });
    }
    if (action === "delete-excerpt") this.emit("excerpt-delete", { excerptId: target.dataset.excerptId });
  };

  private queueCard(excerpt: Excerpt, workspace: Workspace, reason: "orphan" | "invalid"): string {
    return `
      <article class="queue-card ${reason === "invalid" ? "is-invalid" : ""}">
        ${excerptCard(excerpt, workspace, { compact: true })}
        <div class="queue-assign">
          ${
            reason === "orphan"
              ? `<label>归入标签
                  <select data-queue-select="${excerpt.id}">
                    <option value="">选择标签…</option>
                    ${tagOptions(workspace)}
                  </select>
                </label>
                <button class="primary-button small" data-action="assign" data-excerpt-id="${excerpt.id}" ${workspace.tags.length ? "" : "disabled"}>
                  ${icon("check", 14)} 归入
                </button>`
              : `<span class="invalid-explain">${icon("alert", 15)} 正文中已找不到原句，来源页码仍保留</span>
                <button class="quiet-button danger" data-action="delete-excerpt" data-excerpt-id="${excerpt.id}">${icon("trash", 14)} 删除摘录</button>`
          }
        </div>
      </article>
    `;
  }

  private render(): void {
    if (!this.model) return;
    const { workspace } = this.model;
    const orphans = workspace.excerpts.filter((excerpt) => excerpt.tagIds.length === 0);
    const invalid = workspace.excerpts.filter((excerpt) => excerpt.anchorStatus === "invalid");
    this.innerHTML = `
      <div class="inbox-page">
        <header class="page-heading">
          <div>
            <span class="eyebrow">TRIAGE / 待处理区</span>
            <h1>不让任何一条摘录消失。</h1>
            <p>失去标签的摘录与锚点失效的摘录都聚集在这里。原文、来源页码与批注引用始终完整保留。</p>
          </div>
          <button class="quiet-button" data-action="back-reader">${icon("book", 16)} 返回阅读台</button>
        </header>
        <div class="queue-summary">
          <div><strong>${orphans.length}</strong><span>无标签摘录</span></div>
          <div><strong>${invalid.length}</strong><span>锚点失效</span></div>
          <div><strong>${workspace.excerpts.length}</strong><span>摘录总数</span></div>
        </div>
        <section class="queue-section">
          <div class="section-heading">
            <div><span class="number-marker">01</span><h2>等待归类的摘录</h2></div>
            <span>${orphans.length} 条</span>
          </div>
          ${
            orphans.length
              ? `<div class="queue-grid">${orphans
                  .map((excerpt) => this.queueCard(excerpt, workspace, "orphan"))
                  .join("")}</div>`
              : `<div class="queue-empty">${icon("check", 22)}<strong>没有孤立摘录</strong><span>删除标签后，失去全部标签的摘录会出现在这里。</span></div>`
          }
        </section>
        <section class="queue-section">
          <div class="section-heading">
            <div><span class="number-marker">02</span><h2>锚点需要复核</h2></div>
            <span>${invalid.length} 条</span>
          </div>
          ${
            invalid.length
              ? `<div class="queue-grid">${invalid
                  .map((excerpt) => this.queueCard(excerpt, workspace, "invalid"))
                  .join("")}</div>`
              : `<div class="queue-empty">${icon("check", 22)}<strong>所有锚点均有效</strong><span>编辑正文后，系统会自动按引文重新定位；找不到时在此提示。</span></div>`
          }
        </section>
        <aside class="privacy-note">${icon("database", 17)}
          <div><strong>仅保存在这台设备</strong><span>没有后端、模型 API、云存储或平台账号。清除浏览器存储会同时清除这里的数据。</span></div>
        </aside>
        <div class="sr-only">${escapeHtml(workspace.document.title)}</div>
      </div>
    `;
  }
}

customElements.define("inbox-view", InboxView);
