import { appStyles } from "./app-styles";
import { CitationChip } from "./citation-chip";
import { SourceReader } from "./source-reader";
import type { SourceReaderData } from "./source-reader";
import { VersionDialog } from "./version-dialog";
import { ReviewDialog } from "./review-dialog";
import {
  citationForBody,
  citationsForSource,
  currentVersion,
  downloadSnapshot,
  isCitationResolvable,
  loadState,
  replaceSourceVersion,
  resetState,
  resolveCitation,
  saveState,
  sourceForCitation,
} from "../store";
import type {
  AppState,
  AttachmentVersion,
  CitationRecord,
  SourceLocator,
  ToastMessage,
} from "../types";
import { escapeHtml, icon, initials } from "../utils";

type ViewMode = "document" | "library" | "review";

export class CiteApp extends HTMLElement {
  private state: AppState = loadState();
  private viewMode: ViewMode = "document";
  private libraryFilter = "";
  private toasts: ToastMessage[] = [];
  private toastId = 1;
  private readonly versionDialog = new VersionDialog();
  private readonly reviewDialog = new ReviewDialog();

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: "open" });
    shadow.innerHTML = `<style>${appStyles}</style><div class="app"></div>`;
    shadow.append(this.versionDialog, this.reviewDialog);
    shadow.addEventListener("click", (event) => this.handleClick(event));
    shadow.addEventListener("keydown", (event) => {
      const keyboardEvent = event as KeyboardEvent;
      if (keyboardEvent.key !== "Enter" && keyboardEvent.key !== " ") return;
      const target = (event.target as Element).closest<HTMLElement>(
        "[role='button'][data-action]",
      );
      if (!target) return;
      keyboardEvent.preventDefault();
      target.click();
    });
    shadow.addEventListener("input", (event) => this.handleInput(event));
    shadow.addEventListener("version-confirm", (event) => {
      const { version } = (event as CustomEvent<{ version: AttachmentVersion }>)
        .detail;
      this.handleVersionChange(version);
    });
    shadow.addEventListener("review-confirm", (event) => {
      const detail = (
        event as CustomEvent<{
          citationId: string;
          locator: SourceLocator;
        }>
      ).detail;
      this.handleReviewConfirm(detail.citationId, detail.locator);
    });
    shadow.addEventListener("reader-tab", (event) => {
      const { tab } = (event as CustomEvent<{ tab: "source" | "references" }>)
        .detail;
      this.state.panelTab = tab;
      saveState(this.state);
      this.render();
    });
    shadow.addEventListener("request-replace", () => this.openVersionDialog());
    shadow.addEventListener("request-review", (event) => {
      const { citationId } = (
        event as CustomEvent<{ citationId?: string }>
      ).detail;
      if (citationId) this.openReviewDialog(citationId);
    });
    shadow.addEventListener("select-citation", (event) => {
      const { citationId } = (
        event as CustomEvent<{ citationId: string }>
      ).detail;
      this.selectCitation(citationId, true);
    });
    shadow.addEventListener("reader-toast", (event) => {
      const detail = (
        event as CustomEvent<{
          tone: ToastMessage["tone"];
          title: string;
          detail?: string;
        }>
      ).detail;
      this.notify(detail.tone, detail.title, detail.detail);
    });
  }

  connectedCallback(): void {
    const sourceExists = this.state.sources.some(
      (source) => source.id === this.state.selectedSourceId,
    );
    if (!sourceExists) this.state.selectedSourceId = this.state.sources[0]?.id;
    this.render();
  }

  private handleClick(event: Event): void {
    const target = event.target as Element;
    const chip = target.closest<HTMLElement>("citation-chip");
    if (chip?.dataset.citationId) {
      this.selectCitation(chip.dataset.citationId, false);
      return;
    }
    const actionTarget = target.closest<HTMLElement>("[data-action]");
    if (!actionTarget) return;
    const action = actionTarget.dataset.action;
    if (action === "nav") {
      this.viewMode = actionTarget.dataset.view as ViewMode;
      this.render();
    } else if (action === "home-manuscript") {
      this.viewMode = "document";
      this.render();
    } else if (action === "select-source" && actionTarget.dataset.sourceId) {
      this.openSource(actionTarget.dataset.sourceId);
    } else if (action === "review-citation" && actionTarget.dataset.citationId) {
      this.openReviewDialog(actionTarget.dataset.citationId);
    } else if (action === "export") {
      downloadSnapshot(this.state);
      this.notify("success", "本地快照已导出", "包含正文引用、来源与全部版本记录。");
    } else if (action === "reset-demo") {
      if (window.confirm("确定恢复示例数据？当前本地修改将被清除。")) {
        this.state = resetState();
        this.viewMode = "document";
        this.libraryFilter = "";
        this.render();
        this.notify("info", "已恢复示例数据", "所有更改均不会离开此浏览器。");
      }
    }
  }

  private handleInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.matches(".library-search")) return;
    this.libraryFilter = input.value;
    this.renderMain();
    const nextInput = this.shadowRoot?.querySelector<HTMLInputElement>(
      ".library-search",
    );
    nextInput?.focus();
    nextInput?.setSelectionRange(this.libraryFilter.length, this.libraryFilter.length);
  }

  private selectCitation(citationId: string, focusBody: boolean): void {
    const citation = citationForBody(this.state, citationId);
    if (!citation) return;
    this.state.selectedCitationId = citation.id;
    this.state.selectedSourceId = citation.sourceId;
    this.state.panelTab = "source";
    this.viewMode = "document";
    saveState(this.state);
    this.render();
    if (focusBody) {
      requestAnimationFrame(() => this.focusBodyCitation(citation.id));
    }
  }

  private focusBodyCitation(citationId: string): void {
    const chip = this.shadowRoot?.querySelector<HTMLElement>(
      `citation-chip[data-citation-id="${CSS.escape(citationId)}"]`,
    );
    const paragraph = chip?.closest<HTMLElement>(".paragraph");
    if (!paragraph) return;
    paragraph.scrollIntoView({ behavior: "smooth", block: "center" });
    paragraph.classList.add("flash");
    window.setTimeout(() => paragraph.classList.remove("flash"), 1550);
  }

  private openSource(sourceId: string): void {
    const source = this.state.sources.find((item) => item.id === sourceId);
    if (!source) return;
    const citations = citationsForSource(this.state, sourceId).sort(
      (a, b) => a.referenceNumber - b.referenceNumber,
    );
    this.state.selectedSourceId = sourceId;
    this.state.selectedCitationId = citations[0]?.id ?? "";
    this.state.panelTab = "source";
    this.viewMode = "document";
    saveState(this.state);
    this.render();
    if (citations[0]) {
      requestAnimationFrame(() => this.focusBodyCitation(citations[0].id));
    }
  }

  private openVersionDialog(): void {
    const source = this.state.sources.find(
      (item) => item.id === this.state.selectedSourceId,
    );
    if (!source) return;
    this.versionDialog.open(source, currentVersion(source));
  }

  private openReviewDialog(citationId: string): void {
    const citation = citationForBody(this.state, citationId);
    const source = citation
      ? sourceForCitation(this.state, citation)
      : undefined;
    if (!citation || !source) return;
    this.state.selectedCitationId = citation.id;
    this.state.selectedSourceId = source.id;
    this.state.panelTab = "source";
    saveState(this.state);
    this.render();
    this.reviewDialog.open({
      citation,
      source,
      version: currentVersion(source),
    });
  }

  private handleVersionChange(version: AttachmentVersion): void {
    const sourceId = this.state.selectedSourceId;
    const before = this.state.citations.filter(
      (citation) => citation.sourceId === sourceId && citation.status === "review",
    ).length;
    this.state = replaceSourceVersion(this.state, sourceId, version);
    const after = this.state.citations.filter(
      (citation) => citation.sourceId === sourceId && citation.status === "review",
    ).length;
    const affected = after - before;
    saveState(this.state);
    this.render();
    this.notify(
      "warning",
      "附件版本已更换",
      affected > 0
        ? `${affected} 条旧页码引用已暂停跳转，等待逐条复核。`
        : "章节标签仍匹配，现有定位保持有效。",
    );
  }

  private handleReviewConfirm(
    citationId: string,
    locator: SourceLocator,
  ): void {
    const citation = citationForBody(this.state, citationId);
    const source = citation
      ? sourceForCitation(this.state, citation)
      : undefined;
    if (!citation || !source) return;
    this.state = resolveCitation(
      this.state,
      citationId,
      source.activeVersionId,
      locator,
    );
    this.state.selectedCitationId = citationId;
    this.state.selectedSourceId = source.id;
    this.state.panelTab = "source";
    this.viewMode = "document";
    saveState(this.state);
    this.render();
    this.notify("success", "引文定位已恢复", "新的页码或章节位置已写入本地记录。");
    requestAnimationFrame(() => this.focusBodyCitation(citationId));
  }

  private notify(
    tone: ToastMessage["tone"],
    title: string,
    detail?: string,
  ): void {
    const id = this.toastId++;
    this.toasts = [...this.toasts, { id, tone, title, detail }].slice(-3);
    this.renderToasts();
    window.setTimeout(() => {
      this.toasts = this.toasts.filter((toast) => toast.id !== id);
      this.renderToasts();
    }, 4200);
  }

  private renderToasts(): void {
    const stack = this.shadowRoot?.querySelector<HTMLElement>(".toast-stack");
    if (!stack) return;
    stack.innerHTML = this.toasts
      .map(
        (toast) => `
          <div class="toast ${toast.tone}">
            <span class="toast-icon">
              ${icon(
                toast.tone === "warning"
                  ? "alert"
                  : toast.tone === "success"
                    ? "check"
                    : "link",
                12,
              )}
            </span>
            <div>
              <div class="toast-title">${escapeHtml(toast.title)}</div>
              ${
                toast.detail
                  ? `<div class="toast-detail">${escapeHtml(toast.detail)}</div>`
                  : ""
              }
            </div>
          </div>
        `,
      )
      .join("");
  }

  private render(): void {
    const app = this.shadowRoot?.querySelector<HTMLElement>(".app");
    if (!app) return;
    app.innerHTML = `
      ${this.renderTopbar()}
      ${this.renderWorkspace()}
      <div class="toast-stack" aria-live="polite"></div>
    `;
    this.syncReader();
    this.renderToasts();
  }

  private renderMain(): void {
    const main = this.shadowRoot?.querySelector<HTMLElement>(".main");
    if (!main) {
      this.render();
      return;
    }
    main.innerHTML = this.renderMainContent();
  }

  private syncReader(): void {
    const inspector = this.shadowRoot?.querySelector<HTMLElement>(".inspector");
    if (!inspector) return;
    const reader = new SourceReader();
    const data = this.buildReaderData();
    if (data) reader.data = data;
    inspector.replaceChildren(reader);
  }

  private buildReaderData(): SourceReaderData | undefined {
    const source =
      this.state.sources.find(
        (item) => item.id === this.state.selectedSourceId,
      ) ?? this.state.sources[0];
    if (!source) return undefined;
    const selected = citationForBody(this.state, this.state.selectedCitationId);
    const citation =
      selected?.sourceId === source.id ? selected : undefined;
    return {
      source,
      version: currentVersion(source),
      citation,
      citations: citationsForSource(this.state, source.id),
      resolvable: citation
        ? isCitationResolvable(this.state, citation)
        : false,
      tab: this.state.panelTab,
    };
  }

  private renderTopbar(): string {
    return `
      <header class="topbar">
        <div class="brand">
          <span class="logo" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" stroke-width="1.7" stroke-linecap="round">
              <path d="M6 4v8.5A3.5 3.5 0 0 0 9.5 16H18"/>
              <path d="M6 20v-4"/>
              <circle cx="6" cy="20" r="1.5" fill="currentColor" stroke="none"/>
              <path d="m15 12 3 4-3 4"/>
            </svg>
          </span>
          <span class="brand-copy brand-name">
            <span class="brand-cn">引径</span>
            <span class="brand-en">CITE TRAIL</span>
          </span>
        </div>
        <div class="breadcrumb" aria-label="当前位置">
          <span>研究空间</span>
          <span class="slash">/</span>
          <span>城市叙事</span>
          <span class="slash">/</span>
          <strong>${escapeHtml(this.state.manuscript.title)}</strong>
        </div>
        <div class="top-actions">
          <span class="local-badge"><span class="local-dot"></span>仅保存在本机</span>
          <button class="top-icon" data-action="export" title="导出本地快照" aria-label="导出本地快照">
            ${icon("download", 14)}
          </button>
          <button class="top-icon" data-action="reset-demo" title="恢复示例数据" aria-label="恢复示例数据">
            ${icon("reset", 14)}
          </button>
          <span class="avatar" title="${escapeHtml(this.state.manuscript.author)}">
            ${escapeHtml(initials(this.state.manuscript.author))}
          </span>
        </div>
      </header>
    `;
  }

  private renderWorkspace(): string {
    return `
      <div class="workspace">
        ${this.renderSidebar()}
        <main class="main">${this.renderMainContent()}</main>
        <aside class="inspector" aria-label="来源定位器"></aside>
      </div>
    `;
  }

  private renderSidebar(): string {
    const citations = this.state.citations.length;
    const reviewCount = this.state.citations.filter(
      (citation) => citation.status === "review",
    ).length;
    const collections = [
      { name: "城市研究", count: 1, color: "#718b72" },
      { name: "记忆研究", count: 1, color: "#b27a5b" },
      { name: "媒介理论", count: 1, color: "#88809a" },
    ];
    return `
      <aside class="sidebar" aria-label="工作区导航">
        <p class="side-kicker">RESEARCH DESK</p>
        <nav class="nav">
          <button class="nav-btn ${this.viewMode === "document" ? "active" : ""}"
            data-action="nav" data-view="document">
            <span class="nav-icon">${icon("doc", 15)}</span>
            <span>正文与引用</span>
            <span class="nav-count">${citations}</span>
          </button>
          <button class="nav-btn ${this.viewMode === "library" ? "active" : ""}"
            data-action="nav" data-view="library">
            <span class="nav-icon">${icon("library", 15)}</span>
            <span>文献库</span>
            <span class="nav-count">${this.state.sources.length}</span>
          </button>
          <button class="nav-btn ${this.viewMode === "review" ? "active" : ""}"
            data-action="nav" data-view="review">
            <span class="nav-icon">${icon("review", 15)}</span>
            <span>待复核</span>
            <span class="nav-count ${reviewCount ? "alert" : ""}">${reviewCount}</span>
          </button>
        </nav>
        <div class="side-rule"></div>
        <div class="side-heading"><span>文献集</span><span>03</span></div>
        <div class="collection-list">
          ${collections
            .map(
              (collection) => `
                <div class="collection">
                  <span class="collection-dot" style="--dot:${collection.color}"></span>
                  <span>${collection.name}</span>
                  <span>${String(collection.count).padStart(2, "0")}</span>
                </div>
              `,
            )
            .join("")}
        </div>
        <div class="side-rule"></div>
        <div class="side-heading"><span>当前手稿</span><span>DRAFT</span></div>
        <div class="manuscript-card" data-action="home-manuscript" role="button" tabindex="0">
          <div class="manuscript-type">WORKING PAPER · 04</div>
          <div class="manuscript-title">${escapeHtml(this.state.manuscript.title)}</div>
          <div class="manuscript-meta">
            <span>${escapeHtml(this.state.manuscript.wordCount)}</span>
            <i></i>
            <span>${citations} 处引用</span>
          </div>
        </div>
        <div class="side-spacer"></div>
        <div class="privacy">
          <div class="privacy-head">
            ${icon("check", 12)}
            <span>本地优先</span>
          </div>
          <p>无后端、无账号、无云端同步。正文、来源与附件记录只保存在此浏览器。</p>
        </div>
      </aside>
    `;
  }

  private renderMainContent(): string {
    if (this.viewMode === "library") return this.renderLibraryView();
    if (this.viewMode === "review") return this.renderReviewView();
    return this.renderDocumentView();
  }

  private renderDocumentView(): string {
    const reviewCount = this.state.citations.filter(
      (citation) => citation.status === "review",
    ).length;
    const status = reviewCount
      ? `<span class="status-summary alert"><i></i>${reviewCount} 处待复核</span>
         <span class="saved-label">旧页码已暂停跳转</span>`
      : `<span class="status-summary"><i></i>全部定位有效</span>
         <span class="saved-label">最后保存 ${escapeHtml(this.state.manuscript.updatedAt)}</span>`;
    return `
      <header class="main-head">
        <div>
          <div class="main-kicker">MANUSCRIPT · CITATIONS</div>
          <h2 class="main-title">正文与引用</h2>
          <p class="main-sub">点击文中引文查看来源；从右侧引用位置可反查正文。</p>
        </div>
        <div class="main-status">${status}</div>
      </header>
      <div class="doc-scroll">
        <article class="paper">
          <div class="paper-top">
            <span>WORKING DRAFT / 2026</span>
            <span>${escapeHtml(this.state.manuscript.updatedAt)} 修订</span>
          </div>
          <h1>${escapeHtml(this.state.manuscript.title)}</h1>
          <p class="paper-subtitle">${escapeHtml(this.state.manuscript.subtitle)}</p>
          <div class="paper-byline">
            <strong>${escapeHtml(this.state.manuscript.author)}</strong>
            <span class="byline-rule"></span>
            <span>${escapeHtml(this.state.manuscript.wordCount)}</span>
            <span>·</span>
            <span>${this.state.citations.length} 处引文</span>
          </div>
          <div class="title-rule"><span></span></div>
          ${this.state.manuscript.paragraphs
            .map((paragraph) => this.renderParagraph(paragraph))
            .join("")}
          <div class="paper-foot">
            <span>CITE TRAIL / LOCAL WORKSPACE</span>
            <span class="paper-foot-status"><i></i>来源位置已随文保存</span>
          </div>
        </article>
      </div>
    `;
  }

  private renderParagraph(
    paragraph: AppState["manuscript"]["paragraphs"][number],
  ): string {
    const citationIds = paragraph.runs
      .filter((run) => run.type === "citation")
      .map((run) => (run.type === "citation" ? run.citationId : ""));
    return `
      <p class="paragraph" data-citation="${escapeHtml(citationIds.join(" "))}">
        ${paragraph.runs
          .map((run) => {
            if (run.type === "text") return escapeHtml(run.text);
            const citation = citationForBody(this.state, run.citationId);
            if (!citation) return "";
            return this.renderCitationChip(citation);
          })
          .join("")}
      </p>
    `;
  }

  private renderCitationChip(citation: CitationRecord): string {
    const chip = new CitationChip();
    chip.setAttribute("number", String(citation.referenceNumber));
    chip.setAttribute("status", citation.status);
    chip.setAttribute("data-citation-id", citation.id);
    chip.toggleAttribute(
      "selected",
      citation.id === this.state.selectedCitationId,
    );
    return chip.outerHTML;
  }

  private renderLibraryView(): string {
    const query = this.libraryFilter.trim().toLocaleLowerCase("zh-CN");
    const sources = this.state.sources.filter((source) => {
      if (!query) return true;
      return [source.title, source.authors, source.kind, ...source.tags]
        .join(" ")
        .toLocaleLowerCase("zh-CN")
        .includes(query);
    });
    return `
      <header class="main-head">
        <div>
          <div class="main-kicker">LOCAL BIBLIOGRAPHY</div>
          <h2 class="main-title">文献库</h2>
          <p class="main-sub">来源、附件版本与引用关系均保存在此浏览器。</p>
        </div>
        <div class="main-status">
          <span class="status-summary"><i></i>${this.state.sources.length} 个本地来源</span>
          <span class="saved-label">${this.state.citations.length} 处引用</span>
        </div>
      </header>
      <div class="library-scroll">
        <div class="library-tools">
          <label class="search-box">
            ${icon("search", 12)}
            <input class="library-search" type="search" placeholder="检索标题、作者或标签"
              value="${escapeHtml(this.libraryFilter)}" aria-label="检索本地文献" />
          </label>
          <span class="library-hint">点击文献，在正文与来源间打开</span>
        </div>
        ${
          sources.length
            ? `<div class="library-grid">${sources
                .map((source) => {
                  const citations = citationsForSource(
                    this.state,
                    source.id,
                  ).sort((a, b) => a.referenceNumber - b.referenceNumber);
                  const reviewCount = citations.filter(
                    (citation) => citation.status === "review",
                  ).length;
                  const version = currentVersion(source);
                  const index = this.state.sources.indexOf(source) + 1;
                  return `
                    <article class="source-card" style="--accent:${source.accent}"
                      data-action="select-source" data-source-id="${escapeHtml(source.id)}"
                      role="button" tabindex="0">
                      <div class="source-card-top">
                        <span class="source-index">SOURCE ${String(index).padStart(2, "0")}</span>
                        <span class="source-kind">${escapeHtml(source.kind)}</span>
                      </div>
                      <h3>${escapeHtml(source.title)}</h3>
                      <div class="source-card-authors">${escapeHtml(source.authors)} · ${escapeHtml(source.year)}</div>
                      <div class="source-card-tags">
                        ${source.tags
                          .slice(0, 3)
                          .map((tag) => `<span>${escapeHtml(tag)}</span>`)
                          .join("")}
                      </div>
                      <div class="source-card-foot">
                        <span>${escapeHtml(version.label)}</span>
                        <span>·</span>
                        <span>${citations.length} 处引用</span>
                        ${
                          reviewCount
                            ? `<span class="review-flag">· ${reviewCount} 待复核</span>`
                            : ""
                        }
                        <span class="open-arrow">${icon("arrow", 11)}</span>
                      </div>
                    </article>
                  `;
                })
                .join("")}</div>`
            : `<div class="empty-main" style="min-height:340px">
                <div class="empty-main-inner">
                  <div class="empty-main-icon">${icon("search", 19)}</div>
                  <h3>没有匹配的本地文献</h3>
                  <p>换一个标题、作者或标签关键词再试。</p>
                </div>
              </div>`
        }
      </div>
    `;
  }

  private renderReviewView(): string {
    const reviewCitations = this.state.citations
      .filter((citation) => citation.status === "review")
      .sort((a, b) => a.referenceNumber - b.referenceNumber);
    return `
      <header class="main-head">
        <div>
          <div class="main-kicker">ANCHOR REVIEW</div>
          <h2 class="main-title">待复核</h2>
          <p class="main-sub">附件变更后，旧位置不会自动映射，需逐条确认。</p>
        </div>
        <div class="main-status">
          ${
            reviewCitations.length
              ? `<span class="status-summary alert"><i></i>${reviewCitations.length} 处定位已暂停</span>`
              : `<span class="status-summary"><i></i>没有待复核项</span>`
          }
        </div>
      </header>
      <div class="review-scroll">
        ${
          reviewCitations.length
            ? `
              <div class="review-summary">
                <span class="review-summary-icon">${icon("alert", 16)}</span>
                <div>
                  <strong>需要人工确认来源位置</strong>
                  <span>系统不会把旧页码静默套用到新附件。完成复核后，该引文才会恢复正文跳转。</span>
                </div>
              </div>
              <div class="review-list">
                ${reviewCitations
                  .map((citation) => {
                    const source = sourceForCitation(this.state, citation);
                    if (!source) return "";
                    const version = currentVersion(source);
                    const oldVersion = source.versions.find(
                      (item) => item.id === citation.versionId,
                    );
                    return `
                      <article class="review-item">
                        <div class="review-item-head">
                          <div class="review-item-source">
                            <strong>${escapeHtml(source.title)}</strong>
                            <br />引用 [${citation.referenceNumber}] · ${escapeHtml(source.authors)}
                          </div>
                          <span class="review-pill">${icon("alert", 9)} 待复核</span>
                        </div>
                        <div class="review-item-quote">“${escapeHtml(citation.quote)}”</div>
                        <div class="review-item-reason">
                          ${icon("switch", 11)}
                          <span>${escapeHtml(
                            citation.reviewReason ??
                              "附件版本已变化，原定位需要重新确认。",
                          )}</span>
                        </div>
                        <div class="review-item-foot">
                          <span>${escapeHtml(oldVersion?.label ?? "旧版本")} · ${escapeHtml(
                            citation.locator.type === "page"
                              ? `第 ${citation.locator.page} 页`
                              : citation.locator.sectionLabel ?? "章节已缺失",
                          )}</span>
                          <span>→</span>
                          <span>${escapeHtml(version.label)} · ${version.pageCount} 页</span>
                          <button class="review-action" data-action="review-citation"
                            data-citation-id="${escapeHtml(citation.id)}">
                            ${icon("search", 10)} 重新定位
                          </button>
                        </div>
                      </article>
                    `;
                  })
                  .join("")}
              </div>
            `
            : `<div class="all-clear">
                <div>
                  <div class="all-clear-icon">${icon("check", 19)}</div>
                  <h3>所有引用位置都已确认</h3>
                  <p>更换附件版本后，受影响的旧页码会自动回到这里。</p>
                </div>
              </div>`
        }
      </div>
    `;
  }
}

customElements.define("cite-app", CiteApp);


