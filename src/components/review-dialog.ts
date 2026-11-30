import { locatorText } from "../store";
import type {
  AttachmentVersion,
  CitationRecord,
  SourceLocator,
  SourceRecord,
} from "../types";
import { escapeHtml, formatImportedAt, highlightText, icon } from "../utils";

interface ReviewData {
  citation: CitationRecord;
  source: SourceRecord;
  version: AttachmentVersion;
}

export class ReviewDialog extends HTMLElement {
  private data?: ReviewData;
  private mode: "page" | "section" = "page";
  private selectedPage = 1;
  private selectedSectionId = "";
  private searchNote = "";

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot?.addEventListener("click", (event) => {
      const target = (event.target as Element).closest<HTMLElement>(
        "[data-action]",
      );
      if (!target || !this.data) return;
      const action = target.dataset.action;
      if (action === "close") this.close();
      if (action === "mode") {
        this.mode = target.dataset.mode === "section" ? "section" : "page";
        this.searchNote = "";
        this.render();
      }
      if (action === "prev" || action === "next") {
        this.stepPage(action === "next" ? 1 : -1);
      }
      if (action === "search") this.searchQuote();
      if (action === "confirm") this.confirm();
    });
    this.shadowRoot?.addEventListener("change", (event) => {
      const target = event.target as HTMLSelectElement;
      if (target.id === "page-select") {
        this.selectedPage = Number(target.value);
        this.searchNote = "";
        this.render();
      }
      if (target.id === "section-select") {
        this.selectedSectionId = target.value;
        const section = this.data?.version.sections.find(
          (item) => item.id === this.selectedSectionId,
        );
        if (section) this.selectedPage = section.pageNumber;
        this.render();
      }
    });
    this.shadowRoot?.addEventListener("keydown", (event) => {
      if ((event as KeyboardEvent).key === "Escape") this.close();
    });
  }

  open(data: ReviewData): void {
    this.data = data;
    this.mode = "page";
    this.selectedPage = data.citation.locator.page ?? data.version.pages[0]?.number ?? 1;
    this.selectedSectionId =
      data.version.sections.find(
        (section) => section.id === data.citation.locator.sectionId,
      )?.id ??
      data.version.sections[0]?.id ??
      "";
    this.searchNote = "";
    this.render();
    this.setAttribute("open", "");
    this.shadowRoot?.querySelector<HTMLElement>("[data-action='confirm']")?.focus();
  }

  close(): void {
    this.removeAttribute("open");
    this.shadowRoot!.innerHTML = "";
  }

  private stepPage(direction: number): void {
    if (!this.data) return;
    const pages = this.data.version.pages;
    const index = pages.findIndex((page) => page.number === this.selectedPage);
    const next = pages[index + direction];
    if (next) {
      this.selectedPage = next.number;
      this.searchNote = "";
      this.render();
    }
  }

  private searchQuote(): void {
    if (!this.data) return;
    const needle = this.data.citation.quote
      .replace(/[\s，。；：“”‘’、,.!?！？；:]/g, "")
      .slice(0, 24);
    const match = this.data.version.pages.find((page) =>
      page.paragraphs
        .join("")
        .replace(/[\s，。；：“”‘’、,.!?！？；:]/g, "")
        .includes(needle),
    );
    if (match) {
      this.selectedPage = match.number;
      this.searchNote = `在第 ${match.number} 页发现原文片段。请核对上下文后确认。`;
    } else {
      this.searchNote = "未在新版本已收录页面中找到完整原文，请手动核对页码。";
    }
    this.render();
  }

  private confirm(): void {
    if (!this.data) return;
    let locator: SourceLocator;
    if (this.mode === "section") {
      const section = this.data.version.sections.find(
        (item) => item.id === this.selectedSectionId,
      );
      if (!section) return;
      locator = {
        type: "section",
        sectionId: section.id,
        sectionLabel: section.label,
      };
    } else {
      locator = { type: "page", page: this.selectedPage };
    }
    this.dispatchEvent(
      new CustomEvent("review-confirm", {
        bubbles: true,
        composed: true,
        detail: {
          citationId: this.data.citation.id,
          locator,
        },
      }),
    );
    this.close();
  }

  private render(): void {
    if (!this.data) return;
    const { citation, source, version } = this.data;
    const selectedPage =
      version.pages.find((page) => page.number === this.selectedPage) ??
      version.pages[0];
    const pageIndex = version.pages.findIndex(
      (page) => page.number === selectedPage?.number,
    );
    const previous = version.pages[pageIndex - 1];
    const next = version.pages[pageIndex + 1];
    const currentSection = version.sections.find(
      (section) => section.id === this.selectedSectionId,
    );

    this.shadowRoot!.innerHTML = `
      <style>
        :host { display: none; }
        :host([open]) { display: block; }
        * { box-sizing: border-box; }
        button, select { font: inherit; }
        .backdrop {
          position: fixed;
          z-index: 110;
          inset: 0;
          display: grid;
          place-items: center;
          padding: 20px;
          background: rgb(33 37 30 / 42%);
          backdrop-filter: blur(4px);
          animation: fade 140ms ease;
        }
        .dialog {
          display: flex;
          flex-direction: column;
          width: min(700px, 100%);
          max-height: min(780px, calc(100vh - 40px));
          overflow: hidden;
          border: 1px solid #d8d3c4;
          border-radius: 11px;
          background: #fbfaf6;
          box-shadow: 0 30px 90px rgb(27 31 25 / 26%);
          animation: rise 170ms ease;
        }
        .head {
          display: flex;
          flex: 0 0 auto;
          align-items: flex-start;
          justify-content: space-between;
          gap: 20px;
          padding: 21px 24px 17px;
          border-bottom: 1px solid #e7e3d8;
        }
        .kicker {
          margin-bottom: 4px;
          color: #9a713d;
          font: 700 9px/1.4 "IBM Plex Sans", "PingFang SC", sans-serif;
          letter-spacing: 0.12em;
        }
        h2 {
          margin: 0;
          color: #292e27;
          font: 650 20px/1.4 "Noto Serif SC", "Songti SC", serif;
        }
        .sub {
          margin: 4px 0 0;
          color: #8a8e83;
          font: 9px/1.5 "IBM Plex Sans", "PingFang SC", sans-serif;
        }
        .close {
          display: grid;
          flex: 0 0 auto;
          width: 28px;
          height: 28px;
          place-items: center;
          border: 1px solid #e2ded4;
          border-radius: 50%;
          color: #7f8379;
          background: #fffefb;
          cursor: pointer;
        }
        .body {
          flex: 1;
          min-height: 0;
          overflow: auto;
          padding: 17px 24px 20px;
          scrollbar-color: #ccc8bb transparent;
          scrollbar-width: thin;
        }
        .warning {
          display: flex;
          align-items: flex-start;
          gap: 9px;
          padding: 11px 12px;
          border: 1px solid #e8cc97;
          border-radius: 6px;
          color: #805825;
          background: #fdf6e4;
          font: 9.5px/1.65 "IBM Plex Sans", "PingFang SC", sans-serif;
        }
        .warning strong { color: #6f4c19; }
        .old-locator {
          margin-left: auto;
          padding: 3px 6px;
          border: 1px solid #e4ce9f;
          border-radius: 3px;
          color: #8d662c;
          font: 8px/1.3 "IBM Plex Mono", monospace;
          white-space: nowrap;
        }
        .quote {
          margin: 12px 0;
          padding: 9px 12px;
          border-left: 2px solid #bac8b8;
          color: #62685e;
          background: #f2f3ec;
          font: 10px/1.7 "Noto Serif SC", "Songti SC", serif;
        }
        .toolbar {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          margin: 15px 0 10px;
        }
        .modes {
          display: flex;
          padding: 2px;
          border: 1px solid #e0ddd2;
          border-radius: 5px;
          background: #f3f1eb;
        }
        .mode {
          padding: 5px 9px;
          border: 0;
          border-radius: 3px;
          color: #82867c;
          background: transparent;
          font: 9px/1 "IBM Plex Sans", "PingFang SC", sans-serif;
          cursor: pointer;
        }
        .mode.active {
          color: #3e5845;
          background: #fffefb;
          box-shadow: 0 1px 3px rgb(40 45 36 / 9%);
        }
        .search-btn {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 6px 8px;
          border: 1px solid #dcd9cf;
          border-radius: 4px;
          color: #66736a;
          background: #fffefb;
          font: 9px/1 "IBM Plex Sans", "PingFang SC", sans-serif;
          cursor: pointer;
        }
        .search-btn:hover { border-color: #a8b6a6; color: #3f5b47; }
        .command-row {
          display: flex;
          align-items: center;
          gap: 7px;
          margin-bottom: 9px;
        }
        .command-row label {
          color: #858a80;
          font: 9px/1.2 "IBM Plex Sans", "PingFang SC", sans-serif;
        }
        select {
          min-width: 0;
          flex: 1;
          height: 30px;
          padding: 0 8px;
          border: 1px solid #dcd8cc;
          border-radius: 4px;
          color: #52594f;
          background: #fffefb;
          font: 9px/1 "IBM Plex Sans", "PingFang SC", sans-serif;
          outline: none;
        }
        select:focus { border-color: #94a993; box-shadow: 0 0 0 2px rgb(93 123 96 / 10%); }
        .pager {
          display: inline-flex;
          border: 1px solid #dedacf;
          border-radius: 4px;
          overflow: hidden;
        }
        .pager button {
          display: grid;
          width: 29px;
          height: 28px;
          place-items: center;
          border: 0;
          color: #747a70;
          background: #fffefb;
          cursor: pointer;
        }
        .pager button + button { border-left: 1px solid #e8e4db; }
        .pager button:hover:not(:disabled) { background: #f0f3ec; }
        .pager button:disabled { opacity: .3; cursor: default; }
        .search-note {
          margin: 0 0 9px;
          padding: 7px 9px;
          border-radius: 4px;
          color: #55705a;
          background: #eef3ea;
          font: 8.5px/1.5 "IBM Plex Sans", "PingFang SC", sans-serif;
        }
        .preview {
          overflow: hidden;
          border: 1px solid #ded9ca;
          border-radius: 7px;
          background: #fffdf7;
        }
        .preview-top {
          display: flex;
          justify-content: space-between;
          padding: 7px 12px;
          border-bottom: 1px solid #eee9dc;
          color: #a09e93;
          font: 8px/1.4 "IBM Plex Mono", monospace;
        }
        .preview-content { min-height: 155px; padding: 15px 18px; }
        .preview-content h3 {
          margin: 0 0 10px;
          color: #3d423a;
          font: 650 13px/1.5 "Noto Serif SC", "Songti SC", serif;
        }
        .preview-content p {
          margin: 0 0 8px;
          color: #5e635a;
          font: 10px/1.8 "Noto Serif SC", "Songti SC", serif;
          text-align: justify;
        }
        .preview-content p:last-child { margin: 0; }
        mark {
          padding: 1px;
          border-radius: 2px;
          color: #34493a;
          background: #e5efde;
        }
        .section-preview {
          padding: 13px 15px;
          border: 1px solid #ded9ca;
          border-radius: 6px;
          color: #62685e;
          background: #fffdf7;
          font: 9px/1.7 "IBM Plex Sans", "PingFang SC", sans-serif;
        }
        .section-preview strong {
          color: #3e5845;
          font-family: "Noto Serif SC", "Songti SC", serif;
          font-size: 11px;
        }
        .section-preview span { color: #999d93; }
        .foot {
          display: flex;
          flex: 0 0 auto;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
          padding: 13px 24px;
          border-top: 1px solid #e7e3d8;
          background: #f7f5ef;
        }
        .foot-note {
          color: #92968b;
          font: 8.5px/1.45 "IBM Plex Sans", "PingFang SC", sans-serif;
        }
        .foot-actions { display: flex; gap: 8px; }
        .cancel {
          height: 31px;
          padding: 0 13px;
          border: 1px solid #d9d5c9;
          border-radius: 5px;
          color: #6d7167;
          background: #fffefb;
          font: 10px/1 "IBM Plex Sans", "PingFang SC", sans-serif;
          cursor: pointer;
        }
        .confirm {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          height: 31px;
          padding: 0 13px;
          border: 1px solid #38553f;
          border-radius: 5px;
          color: #fff;
          background: #3f6448;
          font: 10px/1 "IBM Plex Sans", "PingFang SC", sans-serif;
          cursor: pointer;
        }
        .confirm:hover { background: #34573d; }
        @keyframes fade { from { opacity: 0; } }
        @keyframes rise { from { opacity: 0; transform: translateY(8px) scale(.99); } }
      </style>
      <div class="backdrop">
        <section class="dialog" role="dialog" aria-modal="true" aria-labelledby="review-title">
          <header class="head">
            <div>
              <div class="kicker">RE-ANCHOR CITATION</div>
              <h2 id="review-title">复核引文位置</h2>
              <p class="sub">${escapeHtml(source.title)} · ${escapeHtml(version.label)}</p>
            </div>
            <button class="close" data-action="close" aria-label="关闭">${icon("close", 13)}</button>
          </header>
          <div class="body">
            <div class="warning">
              ${icon("alert", 14)}
              <span><strong>旧定位不会自动沿用。</strong> 请在新版本中明确选择页码或章节，确认后才恢复跳转。</span>
              <span class="old-locator">${escapeHtml(locatorText(citation.locator))}</span>
            </div>
            <div class="quote">“${escapeHtml(citation.quote)}”</div>
            <div class="toolbar">
              <div class="modes" role="group" aria-label="定位方式">
                <button class="mode ${this.mode === "page" ? "active" : ""}" data-action="mode" data-mode="page">按页码</button>
                <button class="mode ${this.mode === "section" ? "active" : ""}" data-action="mode" data-mode="section">按章节标签</button>
              </div>
              <button class="search-btn" data-action="search">
                ${icon("search", 11)} 在新版中查找引文
              </button>
            </div>
            ${
              this.mode === "page"
                ? `
                  <div class="command-row">
                    <label for="page-select">新版本页码</label>
                    <select id="page-select">
                      ${version.pages
                        .map(
                          (page) =>
                            `<option value="${page.number}" ${page.number === this.selectedPage ? "selected" : ""}>
                              第 ${page.number} 页${page.heading ? ` · ${escapeHtml(page.heading)}` : ""}
                            </option>`,
                        )
                        .join("")}
                    </select>
                    <span class="pager">
                      <button data-action="prev" aria-label="上一页" ${previous ? "" : "disabled"}>${icon("arrow", 11)}</button>
                      <button data-action="next" aria-label="下一页" ${next ? "" : "disabled"}>${icon("arrow", 11)}</button>
                    </span>
                  </div>
                `
                : `
                  <div class="command-row">
                    <label for="section-select">章节标签</label>
                    <select id="section-select">
                      ${version.sections
                        .map(
                          (section) =>
                            `<option value="${escapeHtml(section.id)}" ${section.id === this.selectedSectionId ? "selected" : ""}>
                              ${escapeHtml(section.label)} · 第 ${section.pageNumber} 页
                            </option>`,
                        )
                        .join("")}
                    </select>
                  </div>
                `
            }
            ${this.searchNote ? `<p class="search-note">${escapeHtml(this.searchNote)}</p>` : ""}
            ${
              this.mode === "section"
                ? `<div class="section-preview">
                    <strong>${escapeHtml(currentSection?.label ?? "未选择章节")}</strong>
                    <br /><span>章节起始页：第 ${currentSection?.pageNumber ?? "—"} 页 · ${formatImportedAt(version.importedAt)} 导入</span>
                    <br />选择章节标签后，即使后续版本页数变化，只要同名章节仍存在，定位仍可延续。
                  </div>`
                : selectedPage
                  ? `<div class="preview">
                      <div class="preview-top">
                        <span>新版内容预览</span>
                        <span>PAGE ${selectedPage.number} / ${version.pageCount}</span>
                      </div>
                      <div class="preview-content">
                        ${selectedPage.heading ? `<h3>${escapeHtml(selectedPage.heading)}</h3>` : ""}
                        ${selectedPage.paragraphs
                          .map(
                            (paragraph) =>
                              `<p>${highlightText(paragraph, citation.quote)}</p>`,
                          )
                          .join("")}
                      </div>
                    </div>`
                  : '<div class="section-preview">新版本中暂无可预览页面。</div>'
            }
          </div>
          <footer class="foot">
            <span class="foot-note">确认后会写入一条本地复核记录。</span>
            <span class="foot-actions">
              <button class="cancel" data-action="close">取消</button>
              <button class="confirm" data-action="confirm">
                ${icon("check", 12)} 确认并恢复跳转
              </button>
            </span>
          </footer>
        </section>
      </div>
    `;
  }
}

customElements.define("review-dialog", ReviewDialog);
