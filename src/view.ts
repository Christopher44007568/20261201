import type {
  AppState,
  ChangeEntry,
  SourceSnippet,
  ValidationIssue,
  VersionRule,
  VersionStatus,
} from "./types";
import {
  auditDestinations,
  countBySeverity,
  generateMarkdown,
  orderTypeEntries,
  versionLabel,
} from "./engine";
import { icon } from "./icons";
import type { Store } from "./store";
import { escapeHtml, formatDate } from "./util";

const TYPE_META: Record<string, { label: string; code: string; tone: string }> = {
  Added: { label: "新增", code: "ADDED", tone: "mint" },
  Changed: { label: "变更", code: "CHANGED", tone: "blue" },
  Fixed: { label: "修复", code: "FIXED", tone: "coral" },
  Removed: { label: "移除", code: "REMOVED", tone: "slate" },
  Security: { label: "安全", code: "SECURITY", tone: "amber" },
  Deprecated: { label: "弃用", code: "DEPRECATED", tone: "violet" },
};

const ISSUE_LABELS: Record<ValidationIssue["code"], string> = {
  CROSS_VERSION_REFERENCE: "引用冲突",
  DUPLICATE_REFERENCE: "重复引用",
  DEPENDENCY_MOVED: "依赖拆散",
  DEPENDENCY_MISSING: "依赖缺失",
  DEPENDENCY_CYCLE: "循环依赖",
  DUPLICATE_TITLE: "重复标题",
  DUPLICATE_HEADING: "标题重复",
  VERSION_ORDER: "版本顺序",
  VERSION_DUPLICATE: "版本重复",
  VERSION_INVALID: "版本格式",
  MISSING_REFERENCE: "缺少引用",
  UNASSIGNED_ENTRY: "未归版本",
};

const STATUS_META: Record<
  VersionStatus,
  { label: string; className: string }
> = {
  unreleased: { label: "预发布", className: "preview" },
  stable: { label: "稳定", className: "stable" },
  maintenance: { label: "维护", className: "maintenance" },
  draft: { label: "草稿", className: "draft" },
};

interface ViewContext {
  state: AppState;
  issues: ValidationIssue[];
  blockers: number;
  warnings: number;
  flaggedEntries: Map<string, ValidationIssue[]>;
  flaggedVersions: Set<string>;
  flaggedSnippets: Set<string>;
}

function toneForType(type: string): string {
  return TYPE_META[type]?.tone ?? "slate";
}

function typeLabel(type: string): string {
  return TYPE_META[type]?.label ?? type;
}

function typeCode(type: string): string {
  return TYPE_META[type]?.code ?? type.toUpperCase();
}

function teamForEntry(
  entry: ChangeEntry,
  snippets: SourceSnippet[],
): SourceSnippet | undefined {
  return snippets.find((snippet) => snippet.id === entry.snippetId);
}

function entryRef(entry: ChangeEntry): string {
  return entry.reference || "未编号";
}

function createContext(
  state: AppState,
  issues: ValidationIssue[],
): ViewContext {
  const counts = countBySeverity(issues);
  const flaggedEntries = new Map<string, ValidationIssue[]>();
  const flaggedVersions = new Set<string>();
  const flaggedSnippets = new Set<string>();
  issues.forEach((issue) => {
    issue.entryIds.forEach((id) => {
      const group = flaggedEntries.get(id) ?? [];
      group.push(issue);
      flaggedEntries.set(id, group);
    });
    issue.versionIds.forEach((id) => flaggedVersions.add(id));
    issue.snippetIds.forEach((id) => flaggedSnippets.add(id));
  });
  return {
    state,
    issues,
    blockers: counts.blockers,
    warnings: counts.warnings,
    flaggedEntries,
    flaggedVersions,
    flaggedSnippets,
  };
}

function statusPill(version: VersionRule): string {
  const meta = STATUS_META[version.status];
  return `<span class="status-pill status-${meta.className}">${meta.label}</span>`;
}

function teamDot(accent: string, size = "sm"): string {
  return `<span class="team-dot team-dot-${size}" style="--dot:${escapeHtml(accent)}"></span>`;
}

function renderTopbar(context: ViewContext, store: Store): string {
  const { blockers } = context;
  const publishLabel = blockers > 0 ? "发布已锁定" : "发布变更日志";
  const publishIcon = blockers > 0 ? icon("lock", 17) : icon("arrowRight", 17);
  return `
    <header class="topbar">
      <div class="brand">
        <span class="brand-mark">${icon("merge", 23)}</span>
        <span class="brand-copy">
          <strong>汇流</strong>
          <small>CHANGELOG MERGE</small>
        </span>
      </div>
      <div class="topbar-rule" aria-hidden="true"></div>
      <div class="workspace-meta">
        <span class="local-pill"><span class="local-dot"></span>浏览器本地</span>
        <span class="workspace-path">工作区 <span>/</span> 2026.12 发布列车</span>
      </div>
      <div class="top-actions">
        <button class="button button-ghost top-import" data-action="open-import">
          ${icon("upload", 16)}<span>导入片段</span>
        </button>
        <button class="button button-ghost top-rules" data-action="open-rules">
          ${icon("layers", 16)}<span>版本规则</span>
        </button>
        <button
          class="button button-ghost icon-button"
          data-action="undo"
          title="撤销整批操作"
          aria-label="撤销整批操作"
          ${store.canUndo() ? "" : "disabled"}
        >${icon("undo", 17)}</button>
        <button class="button button-primary publish-button" data-action="publish">
          ${publishIcon}<span>${publishLabel}</span>
          ${
            blockers > 0
              ? `<span class="button-count">${blockers}</span>`
              : `<span class="button-ready-dot"></span>`
          }
        </button>
      </div>
    </header>
  `;
}

function renderBatchStrip(context: ViewContext): string {
  const { state } = context;
  if (state.dirtyChanges === 0) return "";
  const versionPath = state.versions
    .map((version) => version.label)
    .join(" <span>→</span> ");
  return `
    <div class="batch-strip">
      <div class="batch-main">
        <span class="batch-pulse"></span>
        <strong>当前事务</strong>
        <span>${state.dirtyChanges} 项编辑尚未应用</span>
      </div>
      <div class="batch-path">${versionPath}</div>
      <div class="batch-actions">
        <span class="batch-safety">${icon("branch", 14)}依赖闭包实时检查</span>
        <button class="button button-small button-ghost" data-action="undo">撤销整批</button>
        <button class="button button-small button-dark" data-action="apply">应用本批</button>
      </div>
    </div>
  `;
}

function renderSidebar(context: ViewContext): string {
  const { state, flaggedSnippets, flaggedVersions } = context;
  const totalEntries = state.snippets.reduce(
    (total, snippet) => total + snippet.entries.length,
    0,
  );
  const sourceCards = state.snippets
    .map((snippet) => {
      const active = state.teamFilter === snippet.team;
      const noteCount = snippet.notes.length;
      const flagged = flaggedSnippets.has(snippet.id);
      return `
        <button
          class="source-card ${active ? "is-active" : ""} ${flagged ? "has-note" : ""}"
          data-action="filter-team"
          data-team="${escapeHtml(snippet.team)}"
          aria-pressed="${active}"
          style="--team-color:${escapeHtml(snippet.accent)}"
        >
          <span class="source-card-top">
            ${teamDot(snippet.accent, "md")}
            <span class="source-team">${escapeHtml(snippet.team)}</span>
            <span class="source-count">${snippet.entries.length}</span>
          </span>
          <span class="source-file">${icon("file", 13)}${escapeHtml(snippet.fileName)}</span>
          <span class="source-bottom">
            <span>${snippet.importedAt}</span>
            ${
              noteCount > 0
                ? `<span class="source-note">${icon("warning", 11)}${noteCount}</span>`
                : `<span class="source-ok">${icon("check", 11)}已解析</span>`
            }
          </span>
        </button>
      `;
    })
    .join("");

  const versionRows = state.versions
    .map((version, index) => {
      const count = state.snippets.reduce(
        (total, snippet) =>
          total +
          snippet.entries.filter(
            (entry) => entry.versionId === version.id && !entry.excluded,
          ).length,
        0,
      );
      const flagged = flaggedVersions.has(version.id);
      return `
        <div class="version-row ${flagged ? "is-flagged" : ""}">
          <span class="version-index">${String(index + 1).padStart(2, "0")}</span>
          <span class="version-copy">
            <span class="version-title-line">
              <b>v${escapeHtml(version.label)}</b>
              ${statusPill(version)}
            </span>
            <span class="version-sub">${formatDate(version.date)} · ${count} 条</span>
          </span>
          <span class="version-controls">
            <button
              class="mini-icon"
              data-action="version-up"
              data-version="${escapeHtml(version.id)}"
              aria-label="上移 ${escapeHtml(version.label)}"
              title="上移"
              ${index === 0 ? "disabled" : ""}
            >${icon("arrowUp", 13)}</button>
            <button
              class="mini-icon"
              data-action="version-down"
              data-version="${escapeHtml(version.id)}"
              aria-label="下移 ${escapeHtml(version.label)}"
              title="下移"
              ${index === state.versions.length - 1 ? "disabled" : ""}
            >${icon("arrowDown", 13)}</button>
          </span>
        </div>
      `;
    })
    .join("");

  return `
    <aside class="sidebar">
      <div class="sidebar-scroll" data-scroll-key="sidebar">
        <section class="rail-section source-section">
          <div class="rail-heading">
            <span class="rail-eyebrow">输入</span>
            <h2>来源片段 <span>${state.snippets.length}</span></h2>
          </div>
          <div class="source-list">${sourceCards}</div>
          <button class="import-drop" data-action="open-import">
            <span class="import-drop-icon">${icon("upload", 17)}</span>
            <span><b>导入 Markdown</b><small>可一次选择多个片段</small></span>
            <span class="import-plus">+</span>
          </button>
        </section>

        <section class="rail-section rules-section">
          <div class="rail-heading rules-heading">
            <span>
              <span class="rail-eyebrow">规则</span>
              <h2>版本序列</h2>
            </span>
            <button class="text-button" data-action="open-rules">编辑</button>
          </div>
          <div class="version-list">${versionRows}</div>
          <div class="rules-foot">
            <button class="sort-link" data-action="sort-versions">
              ${icon("sort", 14)}按版本号重排
            </button>
            <span>新 → 旧 · 强校验</span>
          </div>
        </section>

        <div class="rail-totals">
          <span><b>${totalEntries}</b> 条原始变更</span>
          <span class="rail-total-divider"></span>
          <span><b>${state.snippets.length}</b> 个团队片段</span>
        </div>

        <div class="local-note">
          <span class="local-note-icon">${icon("lock", 14)}</span>
          <span><b>仅本地处理</b><small>片段不会离开此浏览器</small></span>
        </div>
      </div>
    </aside>
  `;
}

function matchesFilters(
  context: ViewContext,
  entry: ChangeEntry,
): boolean {
  const { state } = context;
  const snippet = teamForEntry(entry, state.snippets);
  if (state.teamFilter && snippet?.team !== state.teamFilter) return false;
  const query = state.search.trim().toLowerCase();
  if (!query) return true;
  return [entry.title, entry.reference, entry.detail, snippet?.team ?? ""]
    .join(" ")
    .toLowerCase()
    .includes(query);
}

function renderEntry(
  context: ViewContext,
  entry: ChangeEntry,
  version: VersionRule,
): string {
  const { state, flaggedEntries } = context;
  const snippet = teamForEntry(entry, state.snippets);
  const issues = flaggedEntries.get(entry.id) ?? [];
  const hasBlocker = issues.some((item) => item.severity === "blocker");
  const flaggedClass = issues.length
    ? hasBlocker
      ? "is-blocked"
      : "is-warned"
    : "";
  const accent = snippet?.accent ?? "#6f7771";
  const dependencyChips =
    entry.dependsOn.length > 0
      ? `<span class="dependency-list">${entry.dependsOn
          .map(
            (reference) =>
              `<span class="dependency-chip">${icon("link", 11)}${escapeHtml(reference)}</span>`,
          )
          .join("")}</span>`
      : `<span class="independent-label">独立变更</span>`;

  if (entry.excluded) {
    return `
      <article class="entry-card is-excluded" data-entry-id="${escapeHtml(entry.id)}">
        <div class="entry-head">
          <span class="ref-badge">${escapeHtml(entryRef(entry))}</span>
          <span class="entry-team">${teamDot(accent, "xs")}${escapeHtml(snippet?.team ?? "未知团队")}</span>
          <span class="excluded-pill">${icon("archive", 11)}已排除</span>
        </div>
        <h4>${escapeHtml(entry.title)}</h4>
        <p class="exclusion-reason">${escapeHtml(entry.exclusionReason || "本批次中不再发布")}</p>
      </article>
    `;
  }

  const moveOptions = state.versions
    .map(
      (target) => `
        <button
          class="move-option ${target.id === version.id ? "is-current" : ""}"
          data-action="move-entry"
          data-entry="${escapeHtml(entry.id)}"
          data-version="${escapeHtml(target.id)}"
          ${target.id === version.id ? "disabled" : ""}
        >
          <span>${target.id === version.id ? icon("pin", 12) : icon("arrowRight", 12)}v${escapeHtml(target.label)}</span>
          <small>${target.id === version.id ? "当前" : formatDate(target.date)}</small>
        </button>
      `,
    )
    .join("");

  return `
    <article
      class="entry-card ${flaggedClass} ${state.selectedEntryId === entry.id ? "is-selected" : ""}"
      data-entry-id="${escapeHtml(entry.id)}"
      draggable="true"
      style="--team-color:${escapeHtml(accent)}"
    >
      <div class="entry-head">
        <span class="ref-badge">${escapeHtml(entryRef(entry))}</span>
        <span class="entry-team">${teamDot(accent, "xs")}${escapeHtml(snippet?.team ?? "未知团队")}</span>
        ${
          issues.length > 0
            ? `<span class="entry-flag" title="${escapeHtml(issues[0]?.title ?? "")}">${icon("warning", 12)}${issues.length}</span>`
            : ""
        }
        <details class="move-menu">
          <summary aria-label="移动 ${escapeHtml(entry.title)}" title="移动条目">${icon("move", 15)}</summary>
          <div class="move-popover">
            <div class="move-popover-head">
              <b>移至版本</b>
              <span>自动检查依赖闭包</span>
            </div>
            <div class="move-options">${moveOptions}</div>
          </div>
        </details>
      </div>
      <h4>${escapeHtml(entry.title)}</h4>
      ${entry.detail ? `<p class="entry-detail">${escapeHtml(entry.detail)}</p>` : ""}
      <div class="entry-foot">
        ${dependencyChips}
        <span class="entry-line" title="来源行">L${entry.line}</span>
      </div>
    </article>
  `;
}

function renderLane(
  context: ViewContext,
  version: VersionRule,
  index: number,
): string {
  const { state, flaggedVersions } = context;
  const active = state.snippets
    .flatMap((snippet) => snippet.entries)
    .filter(
      (entry) =>
        entry.versionId === version.id &&
        !entry.excluded &&
        matchesFilters(context, entry),
    );
  const excluded = state.snippets
    .flatMap((snippet) => snippet.entries)
    .filter(
      (entry) =>
        entry.versionId === version.id &&
        entry.excluded &&
        matchesFilters(context, entry),
    );
  const groups = new Map<string, ChangeEntry[]>();
  active.forEach((entry) => {
    const group = groups.get(entry.type) ?? [];
    group.push(entry);
    groups.set(entry.type, group);
  });
  const types = [...groups.keys()].sort((a, b) => {
    const known = Object.keys(TYPE_META);
    const left = known.indexOf(a);
    const right = known.indexOf(b);
    if (left === -1 && right === -1) return a.localeCompare(b, "zh-CN");
    if (left === -1) return 1;
    if (right === -1) return -1;
    return left - right;
  });
  const flagged = flaggedVersions.has(version.id);
  const typeMarkup = types
    .map((type) => {
      const entries = orderTypeEntries(groups.get(type) ?? []);
      return `
        <section class="type-group">
          <div class="type-heading type-${toneForType(type)}">
            <span class="type-symbol"></span>
            <span class="type-name">${escapeHtml(typeLabel(type))}</span>
            <span class="type-code">${escapeHtml(typeCode(type))}</span>
            <span class="type-count">${entries.length}</span>
          </div>
          <div class="entry-list">
            ${entries.map((entry) => renderEntry(context, entry, version)).join("")}
          </div>
        </section>
      `;
    })
    .join("");
  return `
    <section
      class="version-lane ${flagged ? "has-warning" : ""}"
      data-drop-version="${escapeHtml(version.id)}"
    >
      <header class="lane-head">
        <div class="lane-title-row">
          <span class="lane-index">${String(index + 1).padStart(2, "0")}</span>
          <div class="lane-title">
            <h2>v${escapeHtml(version.label)}</h2>
            <span>${formatDate(version.date)}</span>
          </div>
          ${statusPill(version)}
        </div>
        <div class="lane-summary">
          <span><b>${active.length}</b> 条已归位</span>
          <span class="lane-summary-rule"></span>
          <span>${types.length} 个类型</span>
          ${flagged ? `<span class="lane-check">${icon("warning", 12)}需检查</span>` : ""}
        </div>
      </header>
      <div class="lane-body">
        ${typeMarkup || `<div class="lane-empty">${icon("layers", 20)}<span>拖入变更条目</span><small>此版本还没有匹配项</small></div>`}
        ${
          excluded.length > 0
            ? `<details class="excluded-group">
                <summary>${icon("archive", 13)}已排除 ${excluded.length} 条<span>查看审计</span></summary>
                <div class="excluded-list">${excluded
                  .map((entry) => renderEntry(context, entry, version))
                  .join("")}</div>
              </details>`
            : ""
        }
        <div class="drop-hint">${icon("move", 13)}拖到这里归入 v${escapeHtml(version.label)}</div>
      </div>
    </section>
  `;
}

function renderBoardToolbar(context: ViewContext): string {
  const { state } = context;
  const activeCount = state.snippets
    .flatMap((snippet) => snippet.entries)
    .filter(
      (entry) => !entry.excluded && entry.versionId && matchesFilters(context, entry),
    ).length;
  return `
    <div class="board-toolbar">
      <label class="search-field">
        ${icon("search", 15)}
        <input
          type="search"
          value="${escapeHtml(state.search)}"
          placeholder="搜索标题、团队或 #引用"
          data-focus-key="search"
          data-role="search"
          autocomplete="off"
        />
        ${state.search ? `<button class="search-clear" data-action="clear-search" aria-label="清除搜索">${icon("close", 12)}</button>` : ""}
      </label>
      <div class="toolbar-right">
        ${
          state.teamFilter
            ? `<button class="filter-chip" data-action="clear-team">${teamDot(
                state.snippets.find((snippet) => snippet.team === state.teamFilter)
                  ?.accent ?? "#6f7771",
                "xs",
              )}${escapeHtml(state.teamFilter)}${icon("close", 11)}</button>`
            : `<span class="toolbar-hint">${icon("filter", 13)}全部团队</span>`
        }
        <span class="result-count">${activeCount} 条匹配</span>
      </div>
    </div>
  `;
}

function renderViewTabs(context: ViewContext): string {
  const { state } = context;
  const active = state.snippets
    .flatMap((snippet) => snippet.entries)
    .filter((entry) => !entry.excluded).length;
  const excluded = state.snippets
    .flatMap((snippet) => snippet.entries)
    .filter((entry) => entry.excluded).length;
  return `
    <nav class="view-tabs" role="tablist" aria-label="工作区视图">
      <button class="${state.tab === "board" ? "is-active" : ""}" data-action="set-tab" data-tab="board" role="tab" aria-selected="${state.tab === "board"}">
        ${icon("layers", 15)}汇流板<span class="tab-count">${active}</span>
      </button>
      <button class="${state.tab === "sources" ? "is-active" : ""}" data-action="set-tab" data-tab="sources" role="tab" aria-selected="${state.tab === "sources"}">
        ${icon("file", 15)}原始片段<span class="tab-count">${state.snippets.length}</span>
      </button>
      <button class="${state.tab === "preview" ? "is-active" : ""}" data-action="set-tab" data-tab="preview" role="tab" aria-selected="${state.tab === "preview"}">
        ${icon("branch", 15)}发布预览${excluded > 0 ? `<span class="tab-count muted">${active + excluded}</span>` : `<span class="tab-count">${active}</span>`}
      </button>
    </nav>
  `;
}

function renderCenterHeader(context: ViewContext): string {
  const { state, blockers } = context;
  const current = state.versions[0];
  return `
    <div class="center-intro">
      <div class="intro-copy">
        <span class="center-eyebrow">MERGE ROOM <span>/</span> 2026.12</span>
        <h1>变更汇流板</h1>
        <p>把多个团队的片段对齐到同一个发布序列。</p>
      </div>
      <div class="release-ticket ${blockers > 0 ? "is-held" : "is-ready"}">
        <span class="ticket-label">${blockers > 0 ? "发布暂扣" : "准备发布"}</span>
        <strong>${current ? `v${escapeHtml(current.label)}` : "未配置版本"}</strong>
        <span class="ticket-meta">${blockers > 0 ? `${blockers} 个阻塞项` : "校验通过"}</span>
        <span class="ticket-notch"></span>
      </div>
    </div>
  `;
}

function renderBoard(context: ViewContext): string {
  return `
    ${renderBoardToolbar(context)}
    <div class="board-scroll">
      <div class="board-grid" style="--lane-count:${Math.max(context.state.versions.length, 1)}">
        ${context.state.versions
          .map((version, index) => renderLane(context, version, index))
          .join("")}
      </div>
    </div>
  `;
}

function renderSources(context: ViewContext): string {
  const { state, flaggedSnippets } = context;
  return `
    <div class="sources-view">
      <div class="sources-summary">
        <div>
          <span class="section-kicker">SOURCE OF TRUTH</span>
          <h2>原始片段逐字保留</h2>
          <p>归并只改变条目去向，不重写导入内容。撤销整批后会恢复到这里显示的原文。</p>
        </div>
        <div class="source-summary-stats">
          <span><b>${state.snippets.length}</b> 个片段</span>
          <span><b>${state.snippets.reduce((total, snippet) => total + snippet.entries.length, 0)}</b> 条变更</span>
        </div>
      </div>
      <div class="source-detail-list">
        ${state.snippets
          .map((snippet) => {
            const active = state.teamFilter === snippet.team;
            return `
              <article class="source-detail ${flaggedSnippets.has(snippet.id) ? "has-note" : ""}" style="--team-color:${escapeHtml(snippet.accent)}">
                <header class="source-detail-head">
                  <div class="source-detail-id">
                    ${teamDot(snippet.accent, "md")}
                    <div>
                      <h3>${escapeHtml(snippet.team)}</h3>
                      <span>${icon("file", 12)}${escapeHtml(snippet.fileName)} · ${snippet.entries.length} 条</span>
                    </div>
                  </div>
                  <div class="source-detail-actions">
                    ${snippet.notes.length > 0 ? `<span class="parse-warning">${icon("warning", 12)}${snippet.notes.length} 条解析提示</span>` : `<span class="parse-ok">${icon("check", 12)}逐字读取</span>`}
                    <span class="readonly-pill">${icon("lock", 11)}只读原文</span>
                    <button class="mini-icon" data-action="copy-snippet" data-snippet="${escapeHtml(snippet.id)}" title="复制原文" aria-label="复制 ${escapeHtml(snippet.fileName)}">${icon("copy", 14)}</button>
                    <button class="mini-icon ${active ? "is-active" : ""}" data-action="filter-team" data-team="${escapeHtml(snippet.team)}" title="只看此团队" aria-label="只看 ${escapeHtml(snippet.team)}">${icon("filter", 14)}</button>
                  </div>
                </header>
                <pre class="raw-markdown"><code>${escapeHtml(snippet.originalMarkdown)}</code></pre>
              </article>
            `;
          })
          .join("")}
      </div>
    </div>
  `;
}

function renderPreview(context: ViewContext): string {
  const { state, blockers, warnings } = context;
  const audit = auditDestinations(state);
  const markdown = generateMarkdown(state);
  return `
    <div class="preview-view">
      <div class="preview-summary">
        <div class="preview-copy">
          <span class="section-kicker">RELEASE CANDIDATE</span>
          <h2>${state.published ? "已发布的变更日志" : "发布预览"}</h2>
          <p>按版本、类型、引用编号和依赖顺序生成。仅包含已归位且未排除的条目。</p>
        </div>
        <div class="preview-actions">
          <button class="button button-ghost button-small" data-action="copy-markdown">${icon("copy", 14)}复制</button>
          <button class="button button-dark button-small" data-action="download-markdown">${icon("download", 14)}导出 .md</button>
        </div>
      </div>
      <div class="preview-stats">
        <div class="preview-stat"><span>已归位</span><b>${audit.active}</b><small>条变更</small></div>
        <div class="preview-stat"><span>已排除</span><b>${audit.excluded}</b><small>条审计记录</small></div>
        <div class="preview-stat"><span>唯一去向</span><b>${audit.unique ? "100%" : "异常"}</b><small>${audit.unique ? "每条仅出现一次" : "检测到重复输出"}</small></div>
        <div class="preview-stat ${blockers > 0 ? "is-blocked" : "is-ready"}">
          <span>发布门禁</span><b>${blockers > 0 ? blockers : "通过"}</b><small>${blockers > 0 ? "个阻塞项" : `${warnings} 条复核提醒`}</small>
        </div>
      </div>
      ${
        blockers > 0
          ? `<div class="preview-alert">${icon("lock", 16)}<span><b>发布被阻断</b>同一引用跨版本、依赖拆散或版本顺序错误必须先解决。预览仅供参考。</span></div>`
          : `<div class="preview-alert is-ok">${icon("check", 16)}<span><b>${state.published ? "发布快照已生成" : "可以发布"}</b>发布后可在“原始片段”核对原文，或撤销整批恢复编辑前状态。</span></div>`
      }
      <div class="code-window">
        <div class="code-titlebar">
          <span class="window-dots"><i></i><i></i><i></i></span>
          <span>CHANGELOG.md</span>
          <span>${state.versions.length} 个版本 · ${audit.active} 条</span>
        </div>
        <pre class="changelog-output"><code>${escapeHtml(markdown)}</code></pre>
      </div>
    </div>
  `;
}

function findIssueEntries(
  context: ViewContext,
  issue: ValidationIssue,
): ChangeEntry[] {
  const entries = context.state.snippets.flatMap(
    (snippet) => snippet.entries,
  );
  return issue.entryIds
    .map((id) => entries.find((entry) => entry.id === id))
    .filter((entry): entry is ChangeEntry => Boolean(entry));
}

function renderIssueActions(
  context: ViewContext,
  issue: ValidationIssue,
): string {
  if (
    issue.code === "CROSS_VERSION_REFERENCE" ||
    issue.code === "DUPLICATE_REFERENCE"
  ) {
    const uniqueByVersion = new Map<string, ChangeEntry>();
    findIssueEntries(context, issue).forEach((entry) => {
      if (entry.excluded) return;
      const key = entry.versionId ?? "unassigned";
      if (!uniqueByVersion.has(key)) uniqueByVersion.set(key, entry);
    });
    const buttons = [...uniqueByVersion.values()]
      .map((entry) => {
        const snippet = teamForEntry(entry, context.state.snippets);
        return `
          <button class="issue-action" data-action="resolve-reference" data-entry="${escapeHtml(entry.id)}">
            ${icon("check", 12)}保留 v${escapeHtml(versionLabel(context.state, entry.versionId))} · ${escapeHtml(snippet?.team ?? "条目")}
          </button>
        `;
      })
      .join("");
    return buttons
      ? `<div class="issue-actions">${buttons}</div>`
      : "";
  }
  if (issue.code === "DUPLICATE_TITLE") {
    return `
      <div class="issue-actions">
        <button class="issue-action" data-action="dedupe" data-issue="${escapeHtml(issue.id)}">
          ${icon("check", 12)}保留首条，排除其余
        </button>
      </div>
    `;
  }
  if (issue.code === "DEPENDENCY_MOVED") {
    return `
      <div class="issue-actions">
        <button class="issue-action" data-action="align-dependency" data-issue="${escapeHtml(issue.id)}">
          ${icon("link", 12)}对齐到依赖版本
        </button>
      </div>
    `;
  }
  if (issue.code === "VERSION_ORDER") {
    return `
      <div class="issue-actions">
        <button class="issue-action" data-action="sort-versions">
          ${icon("sort", 12)}按版本号重排
        </button>
      </div>
    `;
  }
  return "";
}

function renderIssue(
  context: ViewContext,
  issue: ValidationIssue,
): string {
  const entries = findIssueEntries(context, issue);
  const references = [
    ...new Set(
      entries
        .filter((entry) => entry.reference)
        .map((entry) => entry.reference),
    ),
  ].slice(0, 5);
  return `
    <article class="issue-card issue-${issue.severity}" id="${escapeHtml(issue.id)}">
      <div class="issue-heading">
        <span class="issue-mark">${icon(issue.severity === "blocker" ? "lock" : "warning", 14)}</span>
        <span class="issue-kind">${escapeHtml(ISSUE_LABELS[issue.code])}</span>
        <span class="issue-level">${issue.severity === "blocker" ? "BLOCKER" : "REVIEW"}</span>
      </div>
      <h3>${escapeHtml(issue.title)}</h3>
      <p>${escapeHtml(issue.message)}</p>
      ${
        references.length > 0 || issue.versionIds.length > 0
          ? `<div class="issue-tags">
              ${references
                .map((reference) => {
                  const entry = entries.find(
                    (item) => item.reference === reference,
                  );
                  return `<button data-action="focus-entry" data-entry="${escapeHtml(entry?.id ?? "")}">${escapeHtml(reference)}</button>`;
                })
                .join("")}
              ${issue.versionIds
                .slice(0, 2)
                .map(
                  (versionId) =>
                    `<span class="issue-version-tag">v${escapeHtml(versionLabel(context.state, versionId))}</span>`,
                )
                .join("")}
            </div>`
          : ""
      }
      ${
        issue.suggestion
          ? `<div class="issue-suggestion">${icon("spark", 11)}${escapeHtml(issue.suggestion)}</div>`
          : ""
      }
      ${renderIssueActions(context, issue)}
    </article>
  `;
}

function renderInspector(context: ViewContext): string {
  const { state, issues, blockers, warnings } = context;
  const audit = auditDestinations(state);
  const visibleIssues = issues.filter(
    (issue) => state.issueFilter === "all" || issue.severity === state.issueFilter,
  );
  const healthLabel =
    blockers > 0 ? "存在阻塞" : warnings > 0 ? "可发布 · 待复核" : "全部通过";
  return `
    <aside class="inspector">
      <div class="inspector-scroll" data-scroll-key="inspector">
        <header class="inspector-head">
          <div>
            <span class="rail-eyebrow">本地校验 · 离线</span>
            <h2>校验中心</h2>
          </div>
          <span class="health-pill ${blockers > 0 ? "is-blocked" : warnings > 0 ? "is-warned" : "is-ready"}">
            <span></span>${healthLabel}
          </span>
        </header>
        ${
          state.publishAttempted && blockers > 0
            ? `<div class="publish-blocked-note">${icon("lock", 14)}发布尝试已被拦截，未生成发布快照。</div>`
            : ""
        }
        <div class="validation-summary">
          <div class="validation-cell blocker-cell">
            <span>阻塞项</span>
            <strong>${blockers}</strong>
            <small>${blockers > 0 ? "阻止应用" : "没有阻塞"}</small>
          </div>
          <div class="validation-cell warning-cell">
            <span>待复核</span>
            <strong>${warnings}</strong>
            <small>标题与格式</small>
          </div>
          <div class="validation-cell destination-cell">
            <span>唯一去向</span>
            <strong>${audit.unique ? audit.active : "!"}</strong>
            <small>${audit.unique ? `共 ${audit.total} 条原始项` : "有重复输出"}</small>
          </div>
        </div>
        <div class="issue-filter-row">
          <button class="${state.issueFilter === "all" ? "is-active" : ""}" data-action="issue-filter" data-filter="all">全部 <span>${issues.length}</span></button>
          <button class="${state.issueFilter === "blocker" ? "is-active" : ""}" data-action="issue-filter" data-filter="blocker">阻塞 <span>${blockers}</span></button>
          <button class="${state.issueFilter === "warning" ? "is-active" : ""}" data-action="issue-filter" data-filter="warning">提醒 <span>${warnings}</span></button>
        </div>
        <div class="issue-list">
          ${
            visibleIssues.length > 0
              ? visibleIssues.map((issue) => renderIssue(context, issue)).join("")
              : `<div class="validation-empty">
                  <span>${icon("check", 20)}</span>
                  <b>${state.issueFilter === "all" ? "校验全部通过" : "此分类没有条目"}</b>
                  <p>${state.issueFilter === "all" ? "版本顺序、引用、依赖与标题检查均无阻塞。" : "切换上方筛选查看其他校验结果。"}</p>
                </div>`
          }
        </div>
        <section class="transaction-log">
          <div class="log-heading">
            <h3>${icon("clock", 14)}事务记录</h3>
            <span>LOCAL</span>
          </div>
          <div class="log-list">
            ${state.log
              .slice(0, 5)
              .map(
                (log, index) => `
                  <div class="log-row ${index === 0 ? "is-latest" : ""}">
                    <span class="log-time">${escapeHtml(log.time)}</span>
                    <span class="log-dot log-${log.kind}"></span>
                    <span class="log-label">${escapeHtml(log.label)}</span>
                  </div>
                `,
              )
              .join("")}
          </div>
        </section>
        <div class="inspector-foot">
          <span>${icon("lock", 11)}无网络请求</span>
          <span>${icon("archive", 11)}原片段不覆写</span>
          <button class="reset-link" data-action="reset-demo">重置示例</button>
        </div>
      </div>
    </aside>
  `;
}

export function renderApplication(
  store: Store,
): string {
  const context = createContext(store.getState(), store.getIssues());
  let view = "";
  if (context.state.tab === "board") view = renderBoard(context);
  if (context.state.tab === "sources") view = renderSources(context);
  if (context.state.tab === "preview") view = renderPreview(context);
  return `
    <div class="app-shell">
      ${renderTopbar(context, store)}
      ${renderBatchStrip(context)}
      <main class="workspace">
        ${renderSidebar(context)}
        <section class="center">
          <div class="center-scroll" data-scroll-key="center">
            ${renderCenterHeader(context)}
            ${renderViewTabs(context)}
            <div class="view-body">${view}</div>
          </div>
        </section>
        ${renderInspector(context)}
      </main>
    </div>
  `;
}
