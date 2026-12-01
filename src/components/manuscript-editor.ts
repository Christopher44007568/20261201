import { icon } from "../icons.ts";
import { escapeHtml } from "./shared.ts";
import type { DeskStore } from "../store.ts";
import type { CitationSegment, Note, Paragraph } from "../types.ts";

const template = document.createElement("template");
template.innerHTML = `
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    :host { display: block; min-width: 0; min-height: 0; background: #ece8df; }
    .editor { display: flex; flex-direction: column; height: 100%; min-height: 0; }
    .toolbar { display: flex; align-items: center; justify-content: space-between; gap: 20px; height: 54px; flex: 0 0 54px; padding: 0 24px; border-bottom: 1px solid var(--line); background: rgba(248,246,240,.93); backdrop-filter: blur(10px); }
    .crumbs { display: flex; align-items: center; gap: 7px; min-width: 0; color: var(--ink-faint); font-size: 11px; white-space: nowrap; }
    .crumbs b { overflow: hidden; color: var(--ink-soft); font-weight: 550; text-overflow: ellipsis; }
    .crumb-sep { color: #b7b0a4; }
    .toolbar-actions { display: flex; align-items: center; gap: 8px; }
    button { font: inherit; }
    .quiet-button, .primary-button { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 11px; border-radius: 5px; cursor: pointer; transition: .16s ease; }
    .quiet-button { border: 1px solid var(--line); background: #fffdf8; color: var(--ink-soft); font-size: 11px; }
    .quiet-button:hover { border-color: var(--line-strong); color: var(--ink); }
    .primary-button { border: 1px solid #923a24; background: var(--accent); color: white; font-size: 11px; box-shadow: 0 1px 2px rgba(95,38,21,.18); }
    .primary-button:hover { background: var(--accent-dark); }
    .canvas-scroll { flex: 1; min-height: 0; overflow: auto; scrollbar-color: #c7c0b3 transparent; }
    .pending-strip { position: sticky; top: 0; z-index: 4; display: flex; align-items: center; justify-content: space-between; gap: 16px; max-width: 720px; margin: 14px auto 0; padding: 9px 13px; border: 1px solid #e3cdbd; border-radius: 6px; background: rgba(253,246,239,.96); color: #87503c; font-size: 11px; box-shadow: 0 4px 14px rgba(83,53,34,.05); }
    .pending-strip[hidden] { display: none; }
    .pending-strip button { padding: 0; border: 0; background: none; color: var(--accent); cursor: pointer; font-size: 11px; font-weight: 650; white-space: nowrap; }
    .paper { position: relative; width: min(720px, calc(100% - 64px)); min-height: calc(100% - 56px); margin: 26px auto 54px; padding: 58px 76px 46px; background: #fffdf8; border: 1px solid rgba(197,187,170,.6); box-shadow: 0 1px 2px rgba(50,38,25,.03), 0 17px 48px rgba(50,38,25,.07); }
    .paper::before { content: ""; position: absolute; inset: 10px; pointer-events: none; border: 1px solid rgba(205,196,181,.2); }
    .paper-head { position: relative; text-align: center; }
    .chapter-no { color: var(--accent); font-family: "Songti SC", "STSong", serif; font-size: 11px; letter-spacing: .3em; }
    h1 { margin: 13px 0 8px; color: #2c2720; font-family: "Songti SC", "STSong", "Noto Serif CJK SC", serif; font-size: clamp(30px, 3vw, 38px); font-weight: 600; letter-spacing: .13em; }
    .chapter-kicker { color: #9a9184; font-family: "Songti SC", "STSong", serif; font-size: 11px; letter-spacing: .12em; }
    .ornament { display: flex; align-items: center; justify-content: center; gap: 10px; margin: 24px 0 32px; color: #c3aa9a; }
    .ornament::before, .ornament::after { content: ""; width: 44px; height: 1px; background: linear-gradient(90deg, transparent, #d7cabe); }
    .ornament::after { background: linear-gradient(90deg, #d7cabe, transparent); }
    .ornament span { width: 5px; height: 5px; transform: rotate(45deg); border: 1px solid #bd9e8c; }
    .prose { color: #332e27; font-family: "Songti SC", "STSong", "Noto Serif CJK SC", serif; font-size: 16.5px; line-height: 2.08; letter-spacing: .025em; }
    .paragraph { position: relative; margin: 0 0 17px; text-indent: 2em; text-align: justify; }
    .paragraph.issue::after { content: ""; position: absolute; top: .87em; right: -23px; width: 4px; height: 4px; border-radius: 50%; background: var(--accent); opacity: .8; }
    .cite-wrap { position: relative; display: inline-flex; align-items: center; vertical-align: super; margin: 0 1px; line-height: 1; }
    .citation { display: inline-grid; place-items: center; min-width: 17px; height: 17px; padding: 0 4px; border: 1px solid #dfcbbf; border-radius: 9px; background: #fcf4ee; color: #a05237; font-family: "PingFang SC", sans-serif; font-size: 9px; font-weight: 650; line-height: 1; white-space: nowrap; cursor: pointer; transition: background .15s ease, color .15s ease, border-color .15s ease, transform .15s ease; }
    .citation:hover { transform: translateY(-1px); border-color: #c89883; background: #f7e5db; }
    .citation.selected { border-color: var(--accent); background: var(--accent); color: white; box-shadow: 0 0 0 2px rgba(167,71,43,.12); }
    .citation.orphan { border-style: dashed; border-color: #c6604b; background: var(--danger-soft); color: var(--danger); }
    .citation.orphan.selected { background: var(--danger); color: white; }
    .cite-remove { position: absolute; z-index: 2; top: -10px; right: -8px; display: grid; place-items: center; width: 15px; height: 15px; padding: 0; border: 1px solid #fffdf8; border-radius: 50%; background: #443d33; color: white; font-family: sans-serif; font-size: 10px; line-height: 1; cursor: pointer; opacity: 0; transform: scale(.7); transition: .14s ease; }
    .cite-wrap:hover .cite-remove, .cite-wrap:focus-within .cite-remove { opacity: 1; transform: scale(1); }
    .cite-remove:hover { background: var(--danger); }
    .end { display: flex; align-items: center; justify-content: center; gap: 11px; margin: 38px 0 27px; color: #b6aa9c; font-family: "Songti SC", serif; font-size: 10px; letter-spacing: .22em; }
    .end::before, .end::after { content: ""; width: 30px; height: 1px; background: #ded4c8; }
    .chapter-summary { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding-top: 18px; border-top: 1px solid #ece5da; color: #9f978a; font-size: 10px; }
    .chapter-summary button { display: inline-flex; align-items: center; gap: 5px; padding: 5px 8px; border: 1px solid #ddd4c7; border-radius: 4px; background: transparent; color: #7f776b; font-size: 10px; cursor: pointer; }
    .chapter-summary button:hover { border-color: #b9aa98; color: var(--accent); }
    @media (max-width: 1100px) {
      .paper { width: calc(100% - 42px); padding: 50px 52px 40px; }
      .toolbar { padding: 0 16px; }
    }
    @media (max-width: 900px) {
      .pending-strip { margin: 10px 14px 0; }
      .paper { width: calc(100% - 28px); margin: 14px auto 30px; padding: 40px 32px 32px; }
      .prose { font-size: 16px; }
    }
    @media (max-width: 540px) {
      .paper { width: 100%; margin: 0; border: 0; padding: 32px 23px; }
      .crumbs span:first-child, .crumb-sep { display: none; }
      .toolbar-actions .quiet-button { display: none; }
    }
  </style>
  <section class="editor" aria-label="书稿正文">
    <div class="toolbar">
      <div class="crumbs"><span>散文集</span><span class="crumb-sep">/</span><b>河山入纸</b><span class="crumb-sep">/</span><span class="current-chapter">第二章</span></div>
      <div class="toolbar-actions">
        <button class="quiet-button" type="button" data-action="select-current">${icon("search", 13)} 定位当前注</button>
        <button class="primary-button" type="button" data-action="renumber-chapter">${icon("sparkle", 13)} 按章重编</button>
      </div>
    </div>
    <div class="pending-strip" hidden><span class="pending-copy"></span><button type="button" data-action="open-pending">前往待处理区 →</button></div>
    <div class="canvas-scroll">
      <article class="paper"></article>
    </div>
  </section>
`;

export class ManuscriptEditor extends HTMLElement {
  private desk: DeskStore | null = null;
  private panelScrollTop = 0;
  private renderedChapterId = "";

  constructor() {
    super();
    this.attachShadow({ mode: "open" }).append(template.content.cloneNode(true));
  }

  set store(value: DeskStore) {
    this.desk = value;
    this.refresh();
  }

  refresh(): void {
    if (!this.desk) return;
    const root = this.shadowRoot;
    if (!root) return;
    const state = this.desk.state;
    const chapter = this.desk.chapter;
    if (this.renderedChapterId && this.renderedChapterId !== chapter.id) {
      this.panelScrollTop = 0;
    }
    this.renderedChapterId = chapter.id;
    const scan = this.desk.scan;
    const notes = new Map(state.book.notes.map((note) => [note.id, note]));
    const issueParagraphs = new Set(
      scan.issues
        .filter((issue) => issue.chapterId === chapter.id)
        .map((issue) => issue.paragraphId)
        .filter(Boolean),
    );
    const removedHere = state.book.removedCitations.filter(
      (item) => item.chapterId === chapter.id,
    );
    const currentChapter = root.querySelector(".current-chapter");
    if (currentChapter) currentChapter.textContent = chapter.indexLabel;

    const strip = root.querySelector<HTMLElement>(".pending-strip");
    const pendingCopy = root.querySelector(".pending-copy");
    if (strip) strip.hidden = removedHere.length === 0;
    if (pendingCopy && removedHere.length) {
      pendingCopy.textContent = `本章有 ${removedHere.length} 处正文引用已移出，注文与原始位置仍安全保留。`;
    }

    const paper = root.querySelector(".paper");
    if (!paper) return;
    const citationCount = scan.citations.filter(
      (citation) => citation.chapterId === chapter.id,
    ).length;
    const noteCount = chapter.footnoteIds.length;
    paper.innerHTML = `
      <header class="paper-head">
        <div class="chapter-no">${escapeHtml(chapter.indexLabel)}</div>
        <h1>${escapeHtml(chapter.title)}</h1>
        <div class="chapter-kicker">${escapeHtml(chapter.kicker)}</div>
        <div class="ornament"><span></span></div>
      </header>
      <div class="prose">
        ${chapter.paragraphs
          .map((paragraph) =>
            this.renderParagraph(
              paragraph,
              chapter.id,
              notes,
              issueParagraphs.has(paragraph.id),
            ),
          )
          .join("")}
      </div>
      <div class="end">终</div>
      <footer class="chapter-summary">
        <span>本章 ${citationCount} 处引用 · ${noteCount} 个脚注定义</span>
        <button type="button" data-action="renumber-chapter">${icon("sparkle", 11)} 重编本章编号</button>
      </footer>
    `;
    this.updatedCallback();
  }

  private renderParagraph(
    paragraph: Paragraph,
    chapterId: string,
    notes: Map<string, Note>,
    hasIssue: boolean,
  ): string {
    const segments = paragraph.segments
      .map((segment, segmentIndex) => {
        if (segment.type === "text") return escapeHtml(segment.value);
        if (segment.removed) return "";
        return this.renderCitation(segment, chapterId, paragraph.id, segmentIndex, notes);
      })
      .join("");
    return `<p class="paragraph ${hasIssue ? "issue" : ""}" data-paragraph="${paragraph.id}">${segments}</p>`;
  }

  private renderCitation(
    segment: CitationSegment,
    chapterId: string,
    paragraphId: string,
    segmentIndex: number,
    notes: Map<string, Note>,
  ): string {
    const note = notes.get(segment.noteId);
    const label = note?.number ?? segment.fallbackNumber ?? "?";
    const selected = this.desk?.state.selectedNoteId === segment.noteId;
    const title = note
      ? `脚注 ${label}：${note.text || "说明缺失"}`
      : `孤立引用 ${label}：没有对应定义`;
    return `<span class="cite-wrap" data-cite-wrap="${segment.noteId}">
      <button type="button" class="citation ${selected ? "selected" : ""} ${note ? "" : "orphan"}"
        title="${escapeHtml(title)}"
        aria-label="查看脚注 ${escapeHtml(label)}"
        data-action="open-citation"
        data-note="${escapeHtml(segment.noteId)}"
        data-chapter="${chapterId}"
        data-paragraph="${paragraphId}"
        data-index="${segmentIndex}">${escapeHtml(label)}</button>
      <button type="button" class="cite-remove"
        title="移除此处引用"
        aria-label="移除正文中的脚注 ${escapeHtml(label)} 引用"
        data-action="remove-citation"
        data-chapter="${chapterId}"
        data-paragraph="${paragraphId}"
        data-index="${segmentIndex}">×</button>
    </span>`;
  }

  connectedCallback(): void {
    this.shadowRoot?.addEventListener("click", (event) => {
      const target = (event.target as Element).closest<HTMLElement>("[data-action]");
      if (!target || !this.desk) return;
      const action = target.dataset.action;

      if (action === "remove-citation") {
        this.desk.removeCitation(
          target.dataset.chapter ?? "",
          target.dataset.paragraph ?? "",
          Number(target.dataset.index),
        );
      }

      if (action === "open-citation") {
        const noteId = target.dataset.note ?? "";
        if (this.desk.state.book.notes.some((note) => note.id === noteId)) {
          this.desk.openNote(noteId);
        } else {
          this.desk.setIssueFilter("orphan-reference");
          this.desk.setAuditTab("issues");
        }
      }

      if (action === "renumber-chapter") {
        this.desk.renumberChapter(this.desk.state.selectedChapterId);
      }

      if (action === "open-pending") {
        this.desk.setAuditTab("issues");
      }

      if (action === "select-current") {
        if (this.desk.state.selectedNoteId) {
          this.desk.openNote(this.desk.state.selectedNoteId);
        } else {
          this.desk.setAuditTab("footnotes");
        }
      }
    });

    this.shadowRoot?.querySelector(".canvas-scroll")?.addEventListener(
      "scroll",
      (event) => {
        this.panelScrollTop = (event.currentTarget as HTMLElement).scrollTop;
      },
      { passive: true },
    );
  }

  updatedCallback(): void {
    const scroller = this.shadowRoot?.querySelector(".canvas-scroll");
    if (scroller) scroller.scrollTop = this.panelScrollTop;
  }

  focusSelectedCitation(): void {
    const citation = this.shadowRoot?.querySelector<HTMLElement>(
      ".citation.selected",
    );
    citation?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

if (!customElements.get("manuscript-editor")) {
  customElements.define("manuscript-editor", ManuscriptEditor);
}
