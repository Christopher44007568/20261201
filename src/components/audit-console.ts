import { icon } from "../icons.ts";
import type { DeskStore } from "../store.ts";
import type { AuditTab, IssueKind, Note, ProofIssue } from "../types.ts";
import { escapeHtml, excerpt } from "./shared.ts";

const template = document.createElement("template");
template.innerHTML = `
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    :host { display: block; min-width: 0; min-height: 0; background: #fbfaf6; border-left: 1px solid var(--line); }
    .console { display: flex; flex-direction: column; height: 100%; min-height: 0; }
    .console-head { flex: 0 0 auto; padding: 19px 20px 15px; border-bottom: 1px solid var(--line); }
    .head-line { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
    .eyebrow { margin-bottom: 5px; color: var(--ink-faint); font-size: 9px; font-weight: 700; letter-spacing: .17em; }
    h2 { margin: 0; color: #302b24; font-family: "Songti SC", "STSong", serif; font-size: 18px; font-weight: 650; letter-spacing: .05em; }
    .health { display: inline-flex; align-items: center; gap: 5px; margin-top: 2px; padding: 4px 7px; border: 1px solid #e1d7ca; border-radius: 4px; background: #f7f3eb; color: #81786a; font-size: 9px; }
    .health.error { border-color: #ead0c8; background: var(--danger-soft); color: var(--danger); }
    .health.ok { border-color: #d2ddcb; background: var(--olive-soft); color: var(--olive); }
    button { font: inherit; }
    .scroll { flex: 1; min-height: 0; overflow-y: auto; scrollbar-color: #d1c9bb transparent; }
    .pending { margin: 14px 14px 0; border: 1px solid #dfd5c7; border-radius: 7px; background: #f7f2e9; overflow: hidden; }
    .pending.empty { background: #f8f6f0; }
    .pending-head { display: flex; align-items: center; justify-content: space-between; padding: 11px 12px 9px; }
    .pending-title { display: flex; align-items: center; gap: 7px; color: #684c3d; font-size: 11px; font-weight: 650; }
    .pending-title svg { color: var(--accent); }
    .pending-count { display: inline-grid; place-items: center; min-width: 17px; height: 17px; padding: 0 5px; border-radius: 9px; background: #ead9cb; color: #8f4d35; font-size: 9px; }
    .pending-caption { margin: -2px 12px 10px 30px; color: #968a7b; font-size: 9px; line-height: 1.5; }
    .pending-list { display: grid; gap: 6px; padding: 0 8px 8px; }
    .pending-card { padding: 10px; border: 1px solid #e8ddd0; border-radius: 6px; background: #fffdf9; }
    .pending-meta { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; color: #9c9182; font-size: 9px; }
    .note-number { display: inline-grid; place-items: center; min-width: 18px; height: 18px; padding: 0 4px; border-radius: 9px; background: var(--accent-soft); color: var(--accent-dark); font-family: "PingFang SC", sans-serif; font-size: 9px; font-weight: 700; }
    .kind-tag { padding: 2px 5px; border: 1px solid #e3d9cc; border-radius: 3px; color: #8a7e6f; font-size: 8px; }
    .pending-text { display: -webkit-box; overflow: hidden; -webkit-line-clamp: 2; -webkit-box-orient: vertical; margin-bottom: 8px; color: #4f493f; font-family: "Songti SC", "STSong", serif; font-size: 11px; line-height: 1.65; }
    .pending-text.missing { color: #ad5e4d; font-family: "PingFang SC", sans-serif; font-style: italic; }
    .pending-actions { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .pending-location { overflow: hidden; color: #aaa093; font-size: 8px; text-overflow: ellipsis; white-space: nowrap; }
    .restore-button { display: inline-flex; align-items: center; gap: 4px; flex: 0 0 auto; height: 24px; padding: 0 8px; border: 1px solid var(--accent); border-radius: 4px; background: #fff; color: var(--accent); font-size: 9px; font-weight: 650; cursor: pointer; }
    .restore-button:hover { background: var(--accent); color: white; }
    .pending-empty { display: flex; align-items: center; gap: 8px; padding: 0 12px 12px; color: #7d8a74; font-size: 9px; }
    .tabs { display: flex; align-items: center; gap: 2px; padding: 12px 14px 0; border-bottom: 1px solid var(--line); }
    .tab { position: relative; display: flex; align-items: center; gap: 5px; padding: 8px 9px 10px; border: 0; background: transparent; color: #989083; font-size: 10px; cursor: pointer; }
    .tab:hover { color: var(--ink); }
    .tab.active { color: var(--ink); font-weight: 650; }
    .tab.active::after { content: ""; position: absolute; right: 8px; bottom: -1px; left: 8px; height: 2px; border-radius: 2px; background: var(--accent); }
    .tab-count { display: inline-grid; place-items: center; min-width: 15px; height: 15px; padding: 0 4px; border-radius: 8px; background: #ede8de; color: #8d8477; font-size: 8px; font-weight: 600; }
    .tab.active .tab-count { background: var(--accent-soft); color: var(--accent); }
    .panel { padding: 14px; }
    .filters { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 11px; }
    .filter { padding: 4px 7px; border: 1px solid #e1dbd0; border-radius: 11px; background: transparent; color: #91897c; font-size: 9px; cursor: pointer; }
    .filter:hover { border-color: #c9c0b2; }
    .filter.active { border-color: #bfa898; background: var(--accent-soft); color: var(--accent-dark); }
    .issue-list { display: grid; gap: 7px; }
    .issue-card { position: relative; overflow: hidden; border: 1px solid #e6e0d5; border-radius: 6px; background: #fffefa; transition: border-color .15s ease, box-shadow .15s ease; }
    .issue-card:hover { border-color: #d4c8b8; box-shadow: 0 3px 10px rgba(45,37,24,.04); }
    .issue-card.selected { border-color: #d2b4a3; box-shadow: inset 2px 0 var(--accent); }
    .issue-body { width: 100%; padding: 11px 11px 8px; border: 0; background: transparent; text-align: left; cursor: pointer; }
    .issue-top { display: flex; align-items: center; gap: 6px; margin-bottom: 5px; }
    .issue-icon { display: grid; place-items: center; width: 17px; height: 17px; border-radius: 4px; }
    .issue-icon.error { background: var(--danger-soft); color: var(--danger); }
    .issue-icon.warning { background: var(--amber-soft); color: var(--amber); }
    .issue-title { color: #443e35; font-size: 10px; font-weight: 650; }
    .issue-detail { margin: 0 0 7px; color: #8f877a; font-size: 9px; line-height: 1.6; }
    .issue-bottom { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .issue-chapter { color: #afa69a; font-size: 8px; }
    .issue-act { padding: 3px 6px; border: 1px solid #e0d6c7; border-radius: 3px; background: #fffdf8; color: #8c5b45; font-size: 8px; cursor: pointer; }
    .issue-act:hover { border-color: #c9a896; }
    .empty-state { padding: 28px 12px; color: #9d9588; text-align: center; font-size: 10px; line-height: 1.6; }
    .empty-state svg { display: block; margin: 0 auto 8px; color: #8c9983; }
    .list-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; color: #928a7d; font-size: 9px; }
    .list-head strong { color: #514a40; font-size: 10px; }
    .note-list { display: grid; gap: 6px; }
    .note-card { border: 1px solid #e7e1d7; border-radius: 6px; background: #fffefa; }
    .note-card.selected { border-color: #d5b7a6; box-shadow: 0 3px 12px rgba(76,50,34,.05); }
    .note-card.missing { border-left: 2px solid var(--danger); }
    .note-card.unused { border-left: 2px solid #c39c5e; }
    .note-main { width: 100%; padding: 9px 10px; border: 0; background: transparent; text-align: left; cursor: pointer; }
    .note-row { display: flex; align-items: flex-start; gap: 8px; }
    .note-copy { min-width: 0; flex: 1; }
    .note-text { display: -webkit-box; overflow: hidden; -webkit-line-clamp: 2; -webkit-box-orient: vertical; color: #514b42; font-family: "Songti SC", "STSong", serif; font-size: 10px; line-height: 1.6; }
    .note-text.empty { color: #b2604d; font-family: "PingFang SC", sans-serif; font-style: italic; }
    .note-sub { margin-top: 4px; color: #aaa195; font-size: 8px; }
    .note-badge { flex: 0 0 auto; padding: 2px 5px; border-radius: 3px; font-size: 8px; }
    .note-badge.missing { background: var(--danger-soft); color: var(--danger); }
    .note-badge.unused { background: var(--amber-soft); color: var(--amber); }
    .note-badge.ok { background: var(--olive-soft); color: var(--olive); }
    .editor-box { padding: 0 10px 10px; border-top: 1px solid #eee8de; }
    .source { padding-top: 8px; color: #9f9587; font-size: 8px; }
    textarea { display: block; width: 100%; min-height: 88px; margin-top: 9px; padding: 8px; resize: vertical; border: 1px solid #ddd4c6; border-radius: 4px; outline: none; background: #fffdf9; color: #3e382f; font-family: "Songti SC", "STSong", serif; font-size: 10px; line-height: 1.7; }
    textarea:focus { border-color: #bf9a85; box-shadow: 0 0 0 2px rgba(167,71,43,.08); }
    .editor-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; margin-top: 7px; }
    .mini-button { display: inline-flex; align-items: center; gap: 3px; height: 23px; padding: 0 7px; border: 1px solid #dfd7ca; border-radius: 4px; background: #fffdf9; color: #81786b; font-size: 8px; cursor: pointer; }
    .mini-button:hover { border-color: #b8aa98; color: #514a40; }
    .mini-button.save { margin-left: auto; border-color: var(--accent); background: var(--accent); color: white; }
    .mini-button.save:hover { background: var(--accent-dark); }
    .mini-button.danger { color: var(--danger); }
    .console-foot { display: flex; align-items: center; gap: 6px; padding: 10px 14px; border-top: 1px solid var(--line); background: #f8f5ee; color: #a2998b; font-size: 8px; }
    .dot { width: 5px; height: 5px; border-radius: 50%; background: #7f9277; }
    @media (max-width: 900px) {
      :host { border-left: 0; border-top: 1px solid var(--line); }
      .console { max-height: none; }
      .scroll { overflow: visible; }
      .console-foot { display: none; }
    }
  </style>
  <section class="console" aria-label="脚注校对控制台">
    <header class="console-head">
      <div class="head-line">
        <div><div class="eyebrow">AUDIT DESK</div><h2>校对控制台</h2></div>
        <span class="health"></span>
      </div>
    </header>
    <div class="scroll">
      <section class="pending"></section>
      <div class="tabs" role="tablist"></div>
      <div class="panel"></div>
    </div>
    <footer class="console-foot"><span class="dot"></span><span>扫描正文引用 · 脚注定义 · 尾注清单</span></footer>
  </section>
`;

export class AuditConsole extends HTMLElement {
  private desk: DeskStore | null = null;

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
    const scan = this.desk.scan;
    const pending = this.desk.pendingNotes;
    const health = root.querySelector(".health");
    if (health) {
      health.className = `health ${scan.issues.length ? (scan.issues.some((issue) => issue.severity === "error") ? "error" : "") : "ok"}`;
      health.innerHTML = scan.issues.length
        ? `${icon("alert", 11)} ${scan.issues.length} 项待确认`
        : `${icon("check", 11)} 全部通过`;
    }

    this.renderPending(pending);
    this.renderTabs();
    this.renderPanel();
  }

  private renderPending(pending: Note[]): void {
    if (!this.desk) return;
    const root = this.shadowRoot;
    const pendingEl = root?.querySelector(".pending");
    if (!root || !pendingEl) return;
    const state = this.desk.state;
    const removedByNote = new Map(
      state.book.removedCitations.map((item) => [item.noteId, item]),
    );
    pendingEl.className = `pending ${pending.length ? "" : "empty"}`;
    pendingEl.innerHTML = `
      <div class="pending-head">
        <span class="pending-title">${icon("flag", 13)} 待处理区 <span class="pending-count">${pending.length}</span></span>
      </div>
      <div class="pending-caption">引用移出正文后，注文与原始位置会完整保留。</div>
      ${
        pending.length
          ? `<div class="pending-list">${pending
              .map((note) => {
                const removed = removedByNote.get(note.id);
                const chapter = state.book.chapters.find(
                  (item) => item.id === note.chapterId,
                );
                const paragraph = chapter?.paragraphs.find(
                  (item) => item.id === removed?.paragraphId,
                );
                const paragraphIndex = paragraph
                  ? (chapter?.paragraphs.indexOf(paragraph) ?? 0) + 1
                  : null;
                return `<div class="pending-card">
                  <div class="pending-meta">
                    <span class="note-number">${escapeHtml(note.number)}</span>
                    <span class="kind-tag">${note.kind === "endnote" ? "尾注" : "脚注"}</span>
                    <span>${escapeHtml(chapter?.indexLabel ?? "")}</span>
                  </div>
                  <div class="pending-text ${note.text.trim() ? "" : "missing"}">${escapeHtml(excerpt(note.text, 56))}</div>
                  <div class="pending-actions">
                    <span class="pending-location">${removed && paragraphIndex ? `原位置 · 第 ${paragraphIndex} 段` : "原引用位置未记录"}</span>
                    <button type="button" class="restore-button" data-action="${removed ? "restore-citation" : "insert-citation"}" data-note="${note.id}">
                      ${icon("restore", 11)} ${removed ? "恢复引用" : "补入正文"}
                    </button>
                  </div>
                </div>`;
              })
              .join("")}</div>`
          : `<div class="pending-empty">${icon("check", 12)} 暂无移出的引用</div>`
      }
    `;
  }

  private renderTabs(): void {
    if (!this.desk) return;
    const root = this.shadowRoot;
    if (!root) return;
    const tabHost = root.querySelector(".tabs");
    if (!tabHost) return;
    const state = this.desk.state;
    const scan = this.desk.scan;
    const chapter = this.desk.chapter;
    const tabs: Array<{ id: AuditTab; label: string; count: number }> = [
      { id: "issues", label: "问题", count: scan.issues.length },
      { id: "footnotes", label: "脚注定义", count: chapter.footnoteIds.length },
      {
        id: "endnotes",
        label: "尾注清单",
        count: state.book.notes.filter((note) => note.kind === "endnote").length,
      },
    ];
    tabHost.innerHTML = tabs
      .map(
        (tab) => `<button type="button" role="tab" class="tab ${state.auditTab === tab.id ? "active" : ""}"
          aria-selected="${state.auditTab === tab.id}" data-tab="${tab.id}">
          ${tab.label}<span class="tab-count">${tab.count}</span>
        </button>`,
      )
      .join("");
  }

  private renderPanel(): void {
    if (!this.desk) return;
    const root = this.shadowRoot;
    const panel = root?.querySelector(".panel");
    if (!root || !panel) return;
    const tab = this.desk.state.auditTab;
    if (tab === "issues") {
      panel.innerHTML = this.renderIssues();
    } else if (tab === "footnotes") {
      panel.innerHTML = this.renderNotes("footnote");
    } else {
      panel.innerHTML = this.renderNotes("endnote");
    }
  }

  private renderIssues(): string {
    if (!this.desk) return "";
    const state = this.desk.state;
    const scan = this.desk.scan;
    const filter = state.issueFilter;
    const filtered =
      filter === "all" ? scan.issues : scan.issues.filter((issue) => issue.kind === filter);
    const counts: Record<string, number> = {
      all: scan.issues.length,
      "orphan-reference": scan.issues.filter(
        (issue) => issue.kind === "orphan-reference",
      ).length,
      "duplicate-number": scan.issues.filter(
        (issue) => issue.kind === "duplicate-number",
      ).length,
      "missing-text": scan.issues.filter((issue) => issue.kind === "missing-text")
        .length,
    };
    const filterItems: Array<{ id: IssueKind | "all"; label: string }> = [
      { id: "all", label: "全部" },
      { id: "orphan-reference", label: "孤立引用" },
      { id: "duplicate-number", label: "重复编号" },
      { id: "missing-text", label: "缺失说明" },
    ];
    return `
      <div class="filters">
        ${filterItems
          .map(
            (item) => `<button type="button" class="filter ${filter === item.id ? "active" : ""}" data-filter="${item.id}">
              ${item.label} ${counts[item.id] ?? 0}
            </button>`,
          )
          .join("")}
      </div>
      ${
        filtered.length
          ? `<div class="issue-list">${filtered
              .map((issue) => this.renderIssueCard(issue))
              .join("")}</div>`
          : `<div class="empty-state">${icon("check", 23)}<span>当前筛选下没有待处理问题</span></div>`
      }
    `;
  }

  private renderIssueCard(issue: ProofIssue): string {
    if (!this.desk) return "";
    const chapter = this.desk.state.book.chapters.find(
      (item) => item.id === issue.chapterId,
    );
    const selected = Boolean(
      issue.noteId && issue.noteId === this.desk.state.selectedNoteId,
    );
    const action = this.issueAction(issue);
    return `<article class="issue-card ${selected ? "selected" : ""}">
      <button type="button" class="issue-body" data-action="open-issue" data-issue="${issue.id}">
        <span class="issue-top">
          <span class="issue-icon ${issue.severity}">${icon(issue.severity === "error" ? "alert" : "flag", 11)}</span>
          <span class="issue-title">${escapeHtml(issue.title)}</span>
        </span>
        <span class="issue-detail" style="display:block">${escapeHtml(issue.detail)}</span>
        <span class="issue-bottom">
          <span class="issue-chapter">${escapeHtml(chapter?.indexLabel ?? "尾注")} · ${issue.severity === "error" ? "错误" : "提醒"}</span>
        </span>
      </button>
      <div style="padding:0 11px 9px;text-align:right">
        <button type="button" class="issue-act" data-action="${action.action}"
          data-issue="${issue.id}" data-note="${issue.noteId ?? ""}"
          data-chapter="${issue.chapterId}"
          data-paragraph="${issue.paragraphId ?? ""}"
          data-index="${issue.segmentIndex ?? ""}">${action.label}</button>
      </div>
    </article>`;
  }

  private issueAction(issue: ProofIssue): { action: string; label: string } {
    if (issue.kind === "orphan-reference") {
      return { action: "create-definition", label: "补建定义" };
    }
    if (issue.kind === "missing-text") {
      return { action: "edit-note", label: "补写说明" };
    }
    if (issue.kind === "duplicate-number") {
      return { action: "renumber-note-chapter", label: "按章重编" };
    }
    return { action: "edit-note", label: "查看待处理" };
  }

  private renderNotes(kind: "footnote" | "endnote"): string {
    if (!this.desk) return "";
    const state = this.desk.state;
    const chapter = this.desk.chapter;
    const scan = this.desk.scan;
    const orderedIds =
      kind === "footnote" ? chapter.footnoteIds : state.book.endnoteIds;
    const notes = orderedIds
      .map((id) => state.book.notes.find((note) => note.id === id))
      .filter((note): note is Note => Boolean(note));
    const heading =
      kind === "footnote"
        ? `${chapter.indexLabel} · 脚注定义`
        : "全书 · 尾注清单";

    return `
      <div class="list-head"><strong>${escapeHtml(heading)}</strong><span>${notes.length} 条</span></div>
      ${
        notes.length
          ? `<div class="note-list">${notes
              .map((note) => this.renderNoteCard(note, scan.usage.get(note.id)?.length ?? 0))
              .join("")}</div>`
          : `<div class="empty-state">${icon("list", 22)}<span>此处尚无${kind === "footnote" ? "脚注" : "尾注"}定义</span></div>`
      }
    `;
  }

  private renderNoteCard(note: Note, usageCount: number): string {
    if (!this.desk) return "";
    const selected = note.id === this.desk.state.selectedNoteId;
    const missing = !note.text.trim();
    const unused = usageCount === 0;
    const status = missing ? "缺说明" : unused ? "待处理" : "已引用";
    const statusClass = missing ? "missing" : unused ? "unused" : "ok";
    const chapter = this.desk.state.book.chapters.find(
      (item) => item.id === note.chapterId,
    );

    return `<article class="note-card ${selected ? "selected" : ""} ${missing ? "missing" : unused ? "unused" : ""}" data-note-card="${note.id}">
      <button type="button" class="note-main" data-action="open-note" data-note="${note.id}" data-tab="${note.kind === "endnote" ? "endnotes" : "footnotes"}">
        <span class="note-row">
          <span class="note-number">${escapeHtml(note.number)}</span>
          <span class="note-copy">
            <span class="note-text ${missing ? "empty" : ""}">${escapeHtml(missing ? "说明尚未填写" : excerpt(note.text, 96))}</span>
            <span class="note-sub">${escapeHtml(chapter?.indexLabel ?? "")} · ${usageCount} 处正文引用</span>
          </span>
          <span class="note-badge ${statusClass}">${status}</span>
        </span>
      </button>
      ${selected ? this.renderNoteEditor(note, usageCount) : ""}
    </article>`;
  }

  private renderNoteEditor(note: Note, usageCount: number): string {
    const removed = this.desk?.state.book.removedCitations.some(
      (item) => item.noteId === note.id,
    );
    const citationAction = usageCount
      ? `<button type="button" class="mini-button danger" data-action="remove-citation" data-note="${note.id}">${icon("close", 10)} 移出正文</button>`
      : removed
        ? `<button type="button" class="mini-button" data-action="restore-citation" data-note="${note.id}">${icon("restore", 10)} 恢复原引用</button>`
        : `<button type="button" class="mini-button" data-action="insert-citation" data-note="${note.id}">${icon("arrow", 10)} 补入正文</button>`;
    return `<div class="editor-box">
      ${note.sourceLabel ? `<div class="source">来源 · ${escapeHtml(note.sourceLabel)}</div>` : ""}
      <textarea aria-label="${note.kind === "endnote" ? "尾注" : "脚注"} ${escapeHtml(note.number)} 的说明" data-note-input="${note.id}"
        placeholder="补写这处${note.kind === "endnote" ? "尾注" : "脚注"}的说明…">${escapeHtml(note.text)}</textarea>
      <div class="editor-actions">
        ${citationAction}
        <button type="button" class="mini-button" data-action="locate-note" data-note="${note.id}">${icon("search", 10)} 定位</button>
        <button type="button" class="mini-button save" data-action="save-note" data-note="${note.id}">${icon("check", 10)} 保存说明</button>
      </div>
    </div>`;
  }

  private openIssue(issueId: string): void {
    if (!this.desk) return;
    const issue = this.desk.scan.issues.find((item) => item.id === issueId);
    if (!issue) return;
    if (issue.noteId) {
      const note = this.desk.state.book.notes.find((item) => item.id === issue.noteId);
      if (note) {
        this.desk.openNote(note.id, note.kind === "endnote" ? "endnotes" : "footnotes");
      }
      return;
    }
    this.desk.setIssueFilter(issue.kind);
    this.desk.setAuditTab("issues");
  }

  connectedCallback(): void {
    this.shadowRoot?.addEventListener("click", (event) => {
      const element = event.target as Element;
      const tab = element.closest<HTMLElement>("[data-tab]");
      if (tab?.dataset.tab && !tab.dataset.action) {
        this.desk?.setAuditTab(tab.dataset.tab as AuditTab);
        return;
      }

      const filter = element.closest<HTMLElement>("[data-filter]");
      if (filter?.dataset.filter) {
        this.desk?.setIssueFilter(filter.dataset.filter as IssueKind | "all");
        return;
      }

      const target = element.closest<HTMLElement>("[data-action]");
      if (!target || !this.desk) return;
      const action = target.dataset.action;
      const noteId = target.dataset.note ?? "";

      if (action === "open-note" || action === "edit-note") {
        this.desk.openNote(
          noteId,
          target.dataset.tab === "endnotes" ? "endnotes" : "footnotes",
        );
      }

      if (action === "open-issue") {
        this.openIssue(target.dataset.issue ?? "");
      }

      if (action === "create-definition") {
        this.desk.createDefinitionForCitation(
          target.dataset.chapter ?? "",
          target.dataset.paragraph ?? "",
          Number(target.dataset.index),
        );
      }

      if (action === "renumber-note-chapter") {
        this.desk.renumberChapter(target.dataset.chapter ?? "");
      }

      if (action === "restore-citation") {
        this.desk.restoreCitation(noteId);
      }

      if (action === "insert-citation") {
        this.desk.insertCitation(noteId);
      }

      if (action === "remove-citation") {
        this.desk.removeCitationByNoteId(noteId);
      }

      if (action === "save-note") {
        const textarea = this.shadowRoot?.querySelector<HTMLTextAreaElement>(
          `[data-note-input="${noteId}"]`,
        );
        if (textarea) this.desk.updateNoteText(noteId, textarea.value);
      }

      if (action === "locate-note") {
        this.desk.openNote(noteId, target.dataset.tab === "endnotes" ? "endnotes" : "footnotes");
        this.dispatchEvent(
          new CustomEvent("locate-note", {
            detail: noteId,
            bubbles: true,
            composed: true,
          }),
        );
      }
    });

    this.shadowRoot?.addEventListener("keydown", (event) => {
      if (!(event instanceof KeyboardEvent) || !(event.metaKey || event.ctrlKey)) {
        return;
      }
      if (event.key !== "Enter") return;
      const textarea = (event.target as Element).closest<HTMLTextAreaElement>(
        "[data-note-input]",
      );
      if (!textarea || !this.desk) return;
      event.preventDefault();
      this.desk.updateNoteText(textarea.dataset.noteInput ?? "", textarea.value);
    });
  }
}

if (!customElements.get("audit-console")) {
  customElements.define("audit-console", AuditConsole);
}
