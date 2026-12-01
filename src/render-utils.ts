import type { Excerpt, Tag, Workspace } from "./types";
import { childrenOf, escapeHtml, tagPath } from "./utils";

export function tagChips(tagIds: string[], workspace: Workspace): string {
  const tags = tagIds
    .map((id) => workspace.tags.find((tag) => tag.id === id))
    .filter((tag): tag is Tag => Boolean(tag));
  if (!tags.length) return `<span class="tag-chip is-empty">未归类</span>`;
  return tags
    .map((tag) => {
      const path = tagPath(workspace.tags, tag.id);
      return `<span class="tag-chip" style="--chip-color:${tag.color}" title="${escapeHtml(
        path.map((item) => item.name).join(" / ")
      )}"><i></i>${escapeHtml(tag.name)}</span>`;
    })
    .join("");
}

export function tagOptions(workspace: Workspace, selectedId = "", exclude = new Set<string>()): string {
  const lines: string[] = [];
  const walk = (parentId: string | null, depth: number): void => {
    for (const tag of childrenOf(workspace.tags, parentId)) {
      if (exclude.has(tag.id)) continue;
      const path = tagPath(workspace.tags, tag.id);
      lines.push(
        `<option value="${tag.id}" ${selectedId === tag.id ? "selected" : ""}>${"　".repeat(depth)}${escapeHtml(
          tag.name
        )}${path.length > 1 ? `（${escapeHtml(path.slice(0, -1).map((item) => item.name).join(" / "))}）` : ""}</option>`
      );
      walk(tag.id, depth + 1);
    }
  };
  walk(null, 0);
  return lines.join("");
}

export function excerptCard(
  excerpt: Excerpt,
  workspace: Workspace,
  options: { compact?: boolean; active?: boolean } = {}
): string {
  const annotation = workspace.annotations.find((note) => note.id === excerpt.annotationId);
  const overlaps = workspace.excerpts.filter(
    (other) =>
      other.id !== excerpt.id &&
      other.page === excerpt.page &&
      other.paragraph === excerpt.paragraph &&
      other.start < excerpt.end &&
      other.end > excerpt.start
  );
  return `
    <article class="excerpt-card ${options.compact ? "is-compact" : ""} ${options.active ? "is-active" : ""}"
      data-excerpt-id="${excerpt.id}">
      <div class="excerpt-meta">
        <span class="source-page">${escapeHtml(`P.${excerpt.sourcePage}`)}</span>
        ${
          annotation
            ? `<span class="annotation-ref">${escapeHtml(annotation.label)}</span>`
            : `<span class="annotation-ref is-muted">无批注</span>`
        }
        ${overlaps.length ? `<span class="overlap-badge" title="与 ${overlaps.length} 条摘录共用选区">重叠 ×${overlaps.length}</span>` : ""}
      </div>
      <blockquote>${escapeHtml(excerpt.quote)}</blockquote>
      ${
        annotation && !options.compact
          ? `<p class="annotation-note"><span>${escapeHtml(annotation.label)}</span>${escapeHtml(annotation.note)}</p>`
          : ""
      }
      <div class="excerpt-tags">${tagChips(excerpt.tagIds, workspace)}</div>
      <footer class="excerpt-footer">
        <span class="anchor-status ${excerpt.anchorStatus === "invalid" ? "is-invalid" : ""}">
          <i></i>${excerpt.anchorStatus === "invalid" ? "锚点已失效" : `正文 P.${excerpt.page}`}
        </span>
        <span class="excerpt-actions">
          <button data-action="locate" data-excerpt-id="${excerpt.id}" title="定位正文">定位</button>
          <button data-action="open" data-excerpt-id="${excerpt.id}" title="查看摘录详情">详情</button>
        </span>
      </footer>
    </article>
  `;
}
