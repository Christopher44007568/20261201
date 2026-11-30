import type {
  AttachmentVersion,
  CitationRecord,
  SourceRecord,
} from "../types";
import {
  escapeHtml,
  formatImportedAt,
  highlightText,
  icon,
} from "../utils";
import { describeLocator, locatorText } from "../store";

export interface SourceReaderData {
  source: SourceRecord;
  version: AttachmentVersion;
  citation?: CitationRecord;
  citations: CitationRecord[];
  resolvable: boolean;
  tab: "source" | "references";
}

export class SourceReader extends HTMLElement {
  private _data?: SourceReaderData;
  private pageNumber = 1;
  private showVersions = false;
  private lastKey = "";

  set data(value: SourceReaderData) {
    const nextKey = `${value.source.id}:${value.citation?.id ?? "none"}:${value.version.id}`;
    if (nextKey !== this.lastKey) {
      this.lastKey = nextKey;
      this.showVersions = false;
      const sectionPage = value.citation?.locator.sectionId
        ? value.version.sections.find(
            (section) => section.id === value.citation?.locator.sectionId,
          )?.pageNumber
        : undefined;
      this.pageNumber =
        value.citation?.locator.page ??
        sectionPage ??
        value.version.pages[0]?.number ??
        1;
    }
    this._data = value;
    this.render();
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot?.addEventListener("click", (event) => {
      const target = (event.target as Element).closest<HTMLElement>(
        "[data-action]",
      );
      if (!target) return;
      const action = target.dataset.action;
      if (action === "tab") {
        this.emit("reader-tab", { tab: target.dataset.tab });
      } else if (action === "replace") {
        this.emit("request-replace");
      } else if (action === "review") {
        this.emit("request-review", {
          citationId: this._data?.citation?.id,
        });
      } else if (action === "select-citation") {
        this.emit("select-citation", {
          citationId: target.dataset.citationId,
        });
      } else if (action === "versions") {
        this.showVersions = !this.showVersions;
        this.render();
      } else if (action === "prev-page" || action === "next-page") {
        this.movePage(action === "next-page" ? 1 : -1);
      } else if (action === "jump-section") {
        const section = this._data?.version.sections.find(
          (item) => item.id === target.dataset.sectionId,
        );
        if (section) {
          this.pageNumber = section.pageNumber;
          this.render();
        }
      } else if (action === "copy") {
        const quote = this._data?.citation?.quote;
        if (quote) {
          void navigator.clipboard?.writeText(quote);
          this.emit("reader-toast", {
            tone: "success",
            title: "引文已复制",
          });
        }
      }
    });
    this.shadowRoot?.addEventListener("keydown", (event) => {
      const keyboardEvent = event as KeyboardEvent;
      if (keyboardEvent.key !== "Enter" && keyboardEvent.key !== " ") return;
      const target = (event.target as Element).closest<HTMLElement>(
        "[role='button'][data-action]",
      );
      if (!target) return;
      keyboardEvent.preventDefault();
      target.click();
    });
  }

  private emit(name: string, detail: Record<string, unknown> = {}): void {
    this.dispatchEvent(
      new CustomEvent(name, {
        bubbles: true,
        composed: true,
        detail,
      }),
    );
  }

  private movePage(direction: number): void {
    if (!this._data) return;
    const pages = this._data.version.pages;
    const index = pages.findIndex((page) => page.number === this.pageNumber);
    const next = pages[index + direction];
    if (next) {
      this.pageNumber = next.number;
      this.render();
    }
  }

  private render(): void {
    if (!this._data) return;
    const { source, tab } = this._data;
    const reviewCount = this._data.citations.filter(
      (item) => item.status === "review",
    ).length;
    this.shadowRoot!.innerHTML = `
      <style>
        :host {
          display: flex;
          flex-direction: column;
          min-height: 0;
          height: 100%;
          color: #292d27;
          background: #fbfaf6;
          font-family: "IBM Plex Sans", "PingFang SC", "Microsoft YaHei", sans-serif;
        }
        * { box-sizing: border-box; }
        button { font: inherit; }
        .tabs {
          display: flex;
          flex: 0 0 auto;
          align-items: center;
          gap: 22px;
          height: 54px;
          padding: 0 22px;
          border-bottom: 1px solid #e5e1d7;
          background: #fbfaf6;
        }
        .tab {
          position: relative;
          height: 54px;
          padding: 0;
          border: 0;
          color: #85887e;
          background: transparent;
          font-size: 12px;
          font-weight: 600;
          letter-spacing: 0.02em;
          cursor: pointer;
        }
        .tab:hover { color: #343b32; }
        .tab.active { color: #2e4d37; }
        .tab.active::after {
          position: absolute;
          right: 0;
          bottom: -1px;
          left: 0;
          height: 2px;
          border-radius: 2px 2px 0 0;
          background: #416249;
          content: "";
        }
        .tab-count {
          display: inline-grid;
          place-items: center;
          min-width: 18px;
          height: 18px;
          margin-left: 5px;
          padding: 0 5px;
          border-radius: 9px;
          color: #777b70;
          background: #ece9e0;
          font-size: 9px;
        }
        .tab-count.alert { color: #915e1f; background: #f5e7c9; }
        .scroll {
          flex: 1;
          min-height: 0;
          overflow: auto;
          scrollbar-color: #ccc8bb transparent;
          scrollbar-width: thin;
        }
        .source-head {
          padding: 21px 22px 16px;
        }
        .eyebrow {
          display: flex;
          align-items: center;
          gap: 7px;
          margin-bottom: 9px;
          color: #81857a;
          font-size: 9px;
          font-weight: 700;
          letter-spacing: 0.13em;
          text-transform: uppercase;
        }
        .eyebrow-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: var(--source-accent, #45644d);
        }
        h2 {
          margin: 0;
          color: #242a23;
          font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
          font-size: 19px;
          font-weight: 650;
          line-height: 1.45;
          letter-spacing: -0.01em;
        }
        .byline {
          margin: 7px 0 13px;
          color: #777b71;
          font-size: 11px;
          line-height: 1.5;
        }
        .byline strong {
          color: #4b5148;
          font-weight: 600;
        }
        .tags { display: flex; flex-wrap: wrap; gap: 5px; }
        .tag {
          padding: 4px 7px;
          border: 1px solid #e4e1d8;
          border-radius: 4px;
          color: #697066;
          background: #f5f3ed;
          font-size: 9px;
          line-height: 1;
        }
        .divider { height: 1px; margin: 0 22px; background: #ebe8df; }
        .version-box { padding: 15px 22px 17px; }
        .version-label {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 8px;
          color: #84887d;
          font-size: 9px;
          font-weight: 700;
          letter-spacing: 0.1em;
        }
        .version-actions { display: flex; align-items: center; gap: 4px; }
        .text-button {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 4px 5px;
          border: 0;
          border-radius: 4px;
          color: #566b5a;
          background: transparent;
          font-size: 10px;
          cursor: pointer;
        }
        .text-button:hover { background: #eef1ea; }
        .version-file {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 9px 10px;
          border: 1px solid #e4e1d7;
          border-radius: 7px;
          background: #f6f4ee;
        }
        .file-icon {
          display: grid;
          flex: 0 0 auto;
          place-items: center;
          width: 30px;
          height: 34px;
          border: 1px solid #d9ddd2;
          border-radius: 4px;
          color: #52705a;
          background: #fffefb;
        }
        .file-copy { min-width: 0; flex: 1; }
        .file-name {
          overflow: hidden;
          color: #454b43;
          font-size: 10px;
          font-weight: 600;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .file-meta {
          margin-top: 3px;
          color: #92968c;
          font-size: 9px;
        }
        .replace-btn {
          display: inline-flex;
          flex: 0 0 auto;
          align-items: center;
          gap: 4px;
          padding: 6px 7px;
          border: 1px solid #d7d6ca;
          border-radius: 5px;
          color: #666c61;
          background: #fffefb;
          font-size: 9px;
          cursor: pointer;
        }
        .replace-btn:hover { border-color: #9eaa9d; color: #3f5b47; }
        .version-history {
          margin-top: 7px;
          padding: 5px;
          border: 1px solid #e4e1d8;
          border-radius: 6px;
          background: #fffefb;
        }
        .history-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 7px;
          border-radius: 4px;
          color: #6f746a;
          font-size: 9px;
        }
        .history-row + .history-row { border-top: 1px solid #f0ede6; }
        .history-row.current { color: #36533e; background: #f1f5ee; }
        .current-pill {
          padding: 2px 5px;
          border-radius: 3px;
          color: #416148;
          background: #e1ecdf;
          font-size: 8px;
        }
        .reader-body { padding: 0 22px 22px; }
        .locator-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          margin-bottom: 11px;
        }
        .locator-main {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          color: #323a31;
          font-size: 11px;
          font-weight: 600;
        }
        .status-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 4px 7px;
          border-radius: 999px;
          color: #3e6248;
          background: #e8efe4;
          font-size: 8px;
          font-weight: 650;
        }
        .status-pill.review { color: #8f5c1d; background: #f7ecd4; }
        .quote-box {
          position: relative;
          margin-bottom: 12px;
          padding: 10px 12px 10px 14px;
          border-left: 2px solid #b7c8b7;
          border-radius: 0 5px 5px 0;
          color: #5c6359;
          background: #f3f3ec;
          font-family: "Noto Serif SC", "Songti SC", serif;
          font-size: 10px;
          line-height: 1.7;
        }
        .quote-toolbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-top: 7px;
          color: #95998f;
          font-family: "IBM Plex Sans", "PingFang SC", sans-serif;
          font-size: 8px;
        }
        .icon-btn {
          display: inline-grid;
          place-items: center;
          width: 22px;
          height: 22px;
          padding: 0;
          border: 0;
          border-radius: 4px;
          color: #8b9086;
          background: transparent;
          cursor: pointer;
        }
        .icon-btn:hover { color: #4f6755; background: #e9ede6; }
        .review-card {
          overflow: hidden;
          margin-bottom: 14px;
          border: 1px solid #e3c78e;
          border-radius: 8px;
          background: #fffaf0;
        }
        .review-head {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 11px 12px;
          color: #815019;
          background: #f8eed9;
          font-size: 11px;
          font-weight: 700;
        }
        .review-copy {
          padding: 12px;
          color: #75664f;
          font-size: 10px;
          line-height: 1.7;
        }
        .review-copy strong { color: #70501f; }
        .old-locator {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-top: 10px;
          padding: 8px 9px;
          border: 1px dashed #dfc697;
          border-radius: 5px;
          color: #8a642d;
          background: #fffdf8;
          font-size: 9px;
        }
        .review-actions { display: flex; gap: 7px; padding: 0 12px 12px; }
        .primary-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          height: 30px;
          padding: 0 11px;
          border: 1px solid #385541;
          border-radius: 5px;
          color: #fff;
          background: #3f6448;
          font-size: 10px;
          font-weight: 600;
          cursor: pointer;
        }
        .primary-btn:hover { background: #34573d; }
        .secondary-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          height: 30px;
          padding: 0 10px;
          border: 1px solid #ded8c8;
          border-radius: 5px;
          color: #746e60;
          background: #fffefb;
          font-size: 10px;
          cursor: pointer;
        }
        .secondary-btn:hover { border-color: #bfb9a9; }
        .page-shell {
          overflow: hidden;
          border: 1px solid #ddd8ca;
          border-radius: 7px;
          background: #fffdf7;
          box-shadow: 0 9px 26px rgb(55 48 32 / 5%);
        }
        .page-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 8px 12px;
          border-bottom: 1px solid #eee9dc;
          color: #a09e93;
          font-family: "IBM Plex Mono", "SFMono-Regular", monospace;
          font-size: 8px;
          letter-spacing: 0.04em;
        }
        .page-content { min-height: 220px; padding: 20px 20px 24px; }
        .page-heading {
          margin: 0 0 15px;
          color: #353a33;
          font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
          font-size: 15px;
          font-weight: 650;
          line-height: 1.5;
        }
        .page-content p {
          margin: 0 0 12px;
          color: #595e55;
          font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
          font-size: 10.5px;
          line-height: 1.95;
          text-align: justify;
        }
        .page-content p:last-child { margin-bottom: 0; }
        mark {
          margin: 0 -1px;
          padding: 1px;
          border-radius: 2px;
          color: #34493a;
          background: #e6efdf;
          box-shadow: 0 0 0 1px #e6efdf;
        }
        .page-note {
          margin: 9px 2px 0;
          color: #a19f94;
          font-size: 8px;
          text-align: center;
        }
        .page-nav {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 12px;
          border-top: 1px solid #eee9dc;
          background: #faf8f1;
        }
        .page-nav button {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 5px 7px;
          border: 0;
          border-radius: 4px;
          color: #6d7368;
          background: transparent;
          font-size: 9px;
          cursor: pointer;
        }
        .page-nav button:hover:not(:disabled) { background: #eeebe1; }
        .page-nav button:disabled { opacity: 0.35; cursor: default; }
        .page-number {
          color: #555b51;
          font-family: "IBM Plex Mono", monospace;
          font-size: 9px;
        }
        .section-list {
          display: flex;
          flex-wrap: wrap;
          gap: 5px;
          margin-top: 10px;
        }
        .section-chip {
          max-width: 100%;
          overflow: hidden;
          padding: 5px 7px;
          border: 1px solid #e2dfd5;
          border-radius: 4px;
          color: #767c72;
          background: #faf8f2;
          font-size: 8px;
          text-overflow: ellipsis;
          white-space: nowrap;
          cursor: pointer;
        }
        .section-chip:hover { color: #43614b; border-color: #bccabc; }
        .section-chip.active { color: #3f6048; border-color: #b9c9b9; background: #eef3ea; }
        .empty {
          display: grid;
          min-height: 280px;
          place-items: center;
          padding: 30px;
          color: #979b91;
          text-align: center;
          font-size: 11px;
          line-height: 1.7;
        }
        .empty-icon {
          display: grid;
          width: 42px;
          height: 42px;
          margin: 0 auto 10px;
          place-items: center;
          border: 1px solid #e4e0d5;
          border-radius: 50%;
          color: #8b9588;
          background: #f5f3ed;
        }
        .refs { padding: 18px 22px 22px; }
        .refs-intro {
          margin: 0 0 13px;
          color: #898d82;
          font-size: 9px;
          line-height: 1.6;
        }
        .ref-card {
          position: relative;
          margin-bottom: 8px;
          padding: 11px 12px;
          border: 1px solid #e6e2d8;
          border-radius: 6px;
          background: #fffefb;
          cursor: pointer;
          transition: border-color 120ms ease, background 120ms ease;
        }
        .ref-card:hover { border-color: #bdcabb; background: #f9fbf7; }
        .ref-card.review { border-color: #e6d1a7; background: #fffcf5; }
        .ref-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          margin-bottom: 6px;
        }
        .ref-no {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          color: #405b46;
          font-family: "IBM Plex Mono", monospace;
          font-size: 9px;
          font-weight: 650;
        }
        .ref-locator {
          color: #989b91;
          font-size: 8px;
        }
        .ref-quote {
          display: -webkit-box;
          overflow: hidden;
          color: #5d6259;
          font-family: "Noto Serif SC", "Songti SC", serif;
          font-size: 10px;
          line-height: 1.65;
          -webkit-box-orient: vertical;
          -webkit-line-clamp: 2;
        }
        .ref-foot {
          display: flex;
          align-items: center;
          gap: 5px;
          margin-top: 8px;
          color: #a0a398;
          font-size: 8px;
        }
        .ref-foot .warning { color: #9b6a29; }
        .no-refs { padding: 30px 0; color: #999d93; text-align: center; font-size: 10px; }
      </style>
      ${this.renderTemplate()}
    `;

    this.shadowRoot!.host.setAttribute(
      "style",
      `--source-accent:${source.accent}`,
    );
    if (tab === "references" && reviewCount > 0) {
      this.shadowRoot!.querySelector(".tab-count")?.classList.add("alert");
    }
  }

  private renderTemplate(): string {
    if (!this._data) return "";
    const { tab } = this._data;
    const reviewCount = this._data.citations.filter(
      (item) => item.status === "review",
    ).length;
    return `
      <div class="tabs" role="tablist" aria-label="来源面板">
        <button class="tab ${tab === "source" ? "active" : ""}" role="tab"
          aria-selected="${tab === "source"}" data-action="tab" data-tab="source">
          来源详情
        </button>
        <button class="tab ${tab === "references" ? "active" : ""}" role="tab"
          aria-selected="${tab === "references"}" data-action="tab" data-tab="references">
          引用位置 <span class="tab-count ${reviewCount ? "alert" : ""}">${this._data.citations.length}</span>
        </button>
      </div>
      <div class="scroll">
        ${
          tab === "source"
            ? this.renderSource()
            : this.renderReferences()
        }
      </div>
    `;
  }

  private renderSource(): string {
    if (!this._data) return "";
    const { source, version, citation, resolvable } = this._data;
    return `
      <div class="source-head">
        <div class="eyebrow">
          <span class="eyebrow-dot"></span>
          ${escapeHtml(source.kind)} · ${escapeHtml(source.collection)}
        </div>
        <h2>${escapeHtml(source.title)}</h2>
        <p class="byline"><strong>${escapeHtml(source.authors)}</strong> · ${escapeHtml(source.year)} 年</p>
        <div class="tags">
          ${source.tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("")}
        </div>
      </div>
      <div class="divider"></div>
      <div class="version-box">
        <div class="version-label">
          <span>当前附件</span>
          <span class="version-actions">
            <button class="text-button" data-action="versions">
              ${source.versions.length} 个版本 ${icon("chevron", 10)}
            </button>
          </span>
        </div>
        <div class="version-file">
          <span class="file-icon">${icon("file", 15)}</span>
          <span class="file-copy">
            <div class="file-name">${escapeHtml(version.fileName)}</div>
            <div class="file-meta">${escapeHtml(version.label)} · ${version.pageCount} 页 · ${formatImportedAt(version.importedAt)}</div>
          </span>
          <button class="replace-btn" data-action="replace">
            ${icon("switch", 11)} 更换附件
          </button>
        </div>
        ${this.showVersions ? this.renderVersionHistory() : ""}
      </div>
      <div class="divider"></div>
      <div class="reader-body">
        ${
          citation
            ? resolvable
              ? this.renderResolvedReader()
              : this.renderReviewReader()
            : `<div class="empty">
                <div>
                  <div class="empty-icon">${icon("link", 18)}</div>
                  从正文选择一个引用，<br />即可定位到原始附件。
                </div>
              </div>`
        }
      </div>
    `;
  }

  private renderVersionHistory(): string {
    if (!this._data) return "";
    return `
      <div class="version-history">
        ${this._data.source.versions
          .slice()
          .reverse()
          .map(
            (version) => `
              <div class="history-row ${version.id === this._data?.version.id ? "current" : ""}">
                <span>${escapeHtml(version.label)} · ${version.pageCount} 页 · ${formatImportedAt(version.importedAt)}</span>
                ${version.id === this._data?.version.id ? '<span class="current-pill">使用中</span>' : ""}
              </div>
            `,
          )
          .join("")}
      </div>
    `;
  }

  private renderResolvedReader(): string {
    if (!this._data?.citation) return "";
    const { citation, version } = this._data;
    return `
      <div class="locator-bar">
        <span class="locator-main">
          ${icon(citation.locator.type === "page" ? "page" : "section", 13)}
          ${escapeHtml(describeLocator(citation.locator, version))}
        </span>
        <span class="status-pill">${icon("check", 10)} 定位有效</span>
      </div>
      <div class="quote-box">
        “${escapeHtml(citation.quote)}”
        <div class="quote-toolbar">
          <span>引用编号 [${citation.referenceNumber}]</span>
          <button class="icon-btn" data-action="copy" title="复制引文">${icon("link", 12)}</button>
        </div>
      </div>
      ${this.renderPage()}
      ${this.renderSectionTags()}
    `;
  }

  private renderReviewReader(): string {
    if (!this._data?.citation) return "";
    const { citation, source, version } = this._data;
    const oldVersion = source.versions.find(
      (item) => item.id === citation.versionId,
    );
    return `
      <div class="review-card" role="alert">
        <div class="review-head">
          ${icon("alert", 14)}
          定位待复核
        </div>
        <div class="review-copy">
          当前附件已更新为 <strong>${escapeHtml(version.label)}</strong>。
          旧页码不保证仍对应同一段落，因此系统已暂停跳转，避免误入无关内容。
          <div class="old-locator">
            ${icon("page", 12)}
            原定位：${escapeHtml(oldVersion?.label ?? "旧版本")} · ${escapeHtml(
              citation.locator.type === "page"
                ? `第 ${citation.locator.page} 页`
                : citation.locator.sectionLabel ?? "章节已缺失",
            )}
          </div>
        </div>
        <div class="review-actions">
          <button class="primary-btn" data-action="review">
            ${icon("search", 12)} 重新定位
          </button>
        </div>
      </div>
      <div class="locator-bar">
        <span class="locator-main">${icon("link", 13)} 待确认的引文</span>
        <span class="status-pill review">${icon("alert", 9)} 已暂停</span>
      </div>
      <div class="quote-box">
        “${escapeHtml(citation.quote)}”
        <div class="quote-toolbar">
          <span>引用编号 [${citation.referenceNumber}]</span>
          <button class="icon-btn" data-action="copy" title="复制引文">${icon("link", 12)}</button>
        </div>
      </div>
      <div class="empty" style="min-height:160px;padding:18px">
        <div>
          <div class="empty-icon">${icon("alert", 18)}</div>
          附件内容未在此处展示。<br />完成复核后方可恢复页码跳转。
        </div>
      </div>
    `;
  }

  private renderPage(): string {
    if (!this._data) return "";
    const { citation, version } = this._data;
    const selectedPage = version.pages.find(
      (page) => page.number === this.pageNumber,
    );
    if (!selectedPage) {
      return `
        <div class="empty" style="min-height:190px">
          <div>
            <div class="empty-icon">${icon("page", 18)}</div>
            该页未包含在本地示例中。
          </div>
        </div>
      `;
    }
    const pageIndex = version.pages.findIndex(
      (page) => page.number === selectedPage.number,
    );
    const previous = version.pages[pageIndex - 1];
    const next = version.pages[pageIndex + 1];
    return `
      <div class="page-shell">
        <div class="page-top">
          <span>ARCHIVE PREVIEW</span>
          <span>${escapeHtml(version.label)}</span>
        </div>
        <div class="page-content">
          ${
            selectedPage.heading
              ? `<h3 class="page-heading">${escapeHtml(selectedPage.heading)}</h3>`
              : ""
          }
          ${selectedPage.paragraphs
            .map(
              (paragraph) =>
                `<p>${highlightText(
                  paragraph,
                  citation?.quote ?? "",
                )}</p>`,
            )
            .join("")}
        </div>
        <div class="page-nav">
          <button data-action="prev-page" ${previous ? "" : "disabled"}>
            ${icon("arrow", 11)} 上一页
          </button>
          <span class="page-number">${selectedPage.number} / ${version.pageCount}</span>
          <button data-action="next-page" ${next ? "" : "disabled"}>
            下一页 ${icon("arrow", 11)}
          </button>
        </div>
      </div>
      <p class="page-note">本地示例收录定位附近的页面，原文与页码均为演示数据。</p>
    `;
  }

  private renderSectionTags(): string {
    if (!this._data) return "";
    return `
      <div class="section-list" aria-label="章节标签">
        ${this._data.version.sections
          .map(
            (section) => `
              <button class="section-chip ${
                section.pageNumber === this.pageNumber ? "active" : ""
              }" data-action="jump-section" data-section-id="${escapeHtml(section.id)}">
                ${escapeHtml(section.label)}
              </button>
            `,
          )
          .join("")}
      </div>
    `;
  }

  private renderReferences(): string {
    if (!this._data) return "";
    const citations = this._data.citations
      .slice()
      .sort((a, b) => a.referenceNumber - b.referenceNumber);
    return `
      <div class="refs">
        <p class="refs-intro">这篇手稿中共有 ${citations.length} 处引用指向该来源。点击任意一条可回到正文位置。</p>
        ${
          citations.length
            ? citations
                .map(
                  (citation) => `
                    <div class="ref-card ${citation.status === "review" ? "review" : ""}"
                      role="button" tabindex="0" data-action="select-citation"
                      data-citation-id="${escapeHtml(citation.id)}">
                      <div class="ref-top">
                        <span class="ref-no">${icon("link", 10)} [${citation.referenceNumber}]</span>
                        <span class="ref-locator">${escapeHtml(locatorText(citation.locator))}</span>
                      </div>
                      <div class="ref-quote">“${escapeHtml(citation.quote)}”</div>
                      <div class="ref-foot">
                        ${
                          citation.status === "review"
                            ? `<span class="warning">${icon("alert", 9)} 待复核 · 已暂停跳转</span>`
                            : `<span>${icon("check", 9)} 已定位</span>`
                        }
                        <span>·</span>
                        <span>返回正文 ${icon("arrow", 9)}</span>
                      </div>
                    </div>
                  `,
                )
                .join("")
            : '<div class="no-refs">尚无可显示的引用。</div>'
        }
      </div>
    `;
  }
}

customElements.define("source-reader", SourceReader);
