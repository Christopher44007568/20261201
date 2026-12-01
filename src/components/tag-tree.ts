import { icon } from "../icons";
import type { Tag, Workspace } from "../types";
import { childrenOf, escapeHtml, tagMap } from "../utils";

export interface TagTreeModel {
  workspace: Workspace;
  selectedTagId: string | null;
  batchMode: boolean;
  checkedIds: string[];
  collapsedIds: string[];
}

export class TagTree extends HTMLElement {
  private model: TagTreeModel | null = null;

  connectedCallback(): void {
    this.addEventListener("click", this.handleClick);
  }

  disconnectedCallback(): void {
    this.removeEventListener("click", this.handleClick);
  }

  setData(model: TagTreeModel): void {
    this.model = model;
    this.render();
  }

  private emit(name: string, detail: Record<string, unknown> = {}): void {
    this.dispatchEvent(new CustomEvent(name, { bubbles: true, detail }));
  }

  private handleClick = (event: Event): void => {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-action]");
    if (!target) return;
    event.stopPropagation();
    const action = target.dataset.action;
    const tagId = target.dataset.tagId ?? "";
    if (action === "select") this.emit("tag-select", { tagId });
    if (action === "toggle") this.emit("tag-toggle", { tagId });
    if (action === "check") this.emit("tag-check", { tagId });
    if (action === "add-child") this.emit("tag-add-child", { tagId });
    if (action === "actions") this.emit("tag-actions", { tagId });
  };

  private renderNode(
    tag: Tag,
    depth: number,
    checked: Set<string>,
    collapsed: Set<string>,
    visited: Set<string>
  ): string {
    if (!this.model) return "";
    if (visited.has(tag.id)) return "";
    visited.add(tag.id);
    const { workspace, selectedTagId, batchMode } = this.model;
    const children = childrenOf(workspace.tags, tag.id);
    const isCollapsed = collapsed.has(tag.id);
    const isSelected = selectedTagId === tag.id;
    const direct = workspace.excerpts.filter((excerpt) => excerpt.tagIds.includes(tag.id)).length;
    const descendants = new Set<string>();
    const collected = new Set<string>();
    const collect = (parentId: string): void => {
      childrenOf(workspace.tags, parentId).forEach((child) => {
        if (collected.has(child.id)) return;
        collected.add(child.id);
        descendants.add(child.id);
        collect(child.id);
      });
    };
    collect(tag.id);
    const total = workspace.excerpts.filter(
      (excerpt) => excerpt.tagIds.includes(tag.id) || excerpt.tagIds.some((id) => descendants.has(id))
    ).length;
    const current = tagMap(workspace.tags).get(tag.id);
    if (!current) return "";

    return `
      <div class="tree-node ${isSelected ? "is-selected" : ""} ${isCollapsed ? "is-collapsed" : ""}" style="--depth:${depth}">
        <div class="tree-row" data-action="select" data-tag-id="${tag.id}" role="treeitem" tabindex="0"
          aria-selected="${isSelected}" aria-expanded="${children.length ? !isCollapsed : undefined}">
          <button class="tree-chevron ${children.length ? "" : "is-leaf"}" data-action="toggle" data-tag-id="${tag.id}"
            aria-label="${isCollapsed ? "展开" : "收起"} ${escapeHtml(tag.name)}">
            ${icon("chevron", 14)}
          </button>
          ${
            batchMode
              ? `<button class="tree-check ${checked.has(tag.id) ? "is-checked" : ""}" data-action="check"
                  data-tag-id="${tag.id}" aria-label="选择 ${escapeHtml(tag.name)}" aria-pressed="${checked.has(tag.id)}">
                  ${checked.has(tag.id) ? icon("check", 13) : ""}
                </button>`
              : `<span class="tree-dot" style="--tag-color:${tag.color}"></span>`
          }
          <span class="tree-name">${escapeHtml(tag.name)}</span>
          <span class="tree-count" title="直属 ${direct} 条，含子标签 ${total} 条">${total}</span>
          ${
            batchMode
              ? ""
              : `<span class="tree-actions">
                  <button data-action="add-child" data-tag-id="${tag.id}" title="新建子标签" aria-label="新建子标签">${icon("plus", 14)}</button>
                  <button data-action="actions" data-tag-id="${tag.id}" title="标签操作" aria-label="标签操作">${icon("more", 14)}</button>
                </span>`
          }
        </div>
        ${
          children.length && !isCollapsed
            ? `<div class="tree-children" role="group">${children
                .map((child) => this.renderNode(child, depth + 1, checked, collapsed, visited))
                .join("")}</div>`
            : ""
        }
      </div>
    `;
  }

  private render(): void {
    if (!this.model) return;
    const roots = childrenOf(this.model.workspace.tags, null);
    const checked = new Set(this.model.checkedIds);
    const collapsed = new Set(this.model.collapsedIds);
    this.innerHTML = roots.length
      ? `<div class="tag-tree" role="tree">${roots
          .map((tag) => this.renderNode(tag, 0, checked, collapsed, new Set()))
          .join("")}</div>`
      : `<div class="tree-empty">${icon("layers", 22)}<span>还没有标签</span></div>`;
  }
}

customElements.define("tag-tree", TagTree);
