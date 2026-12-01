import "./chapter-rail.ts";
import "./manuscript-editor.ts";
import "./audit-console.ts";
import { icon } from "../icons.ts";
import { DeskStore } from "../store.ts";
import type { ChapterRail } from "./chapter-rail.ts";
import type { ManuscriptEditor } from "./manuscript-editor.ts";
import type { AuditConsole } from "./audit-console.ts";
import { relativeTime } from "./shared.ts";

const template = document.createElement("template");
template.innerHTML = `
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    :host { display: block; height: 100vh; }
    .app { display: flex; flex-direction: column; height: 100vh; min-height: 0; background: #f5f2ea; }
    .topbar { display: flex; align-items: center; justify-content: space-between; gap: 24px; height: 62px; flex: 0 0 62px; padding: 0 20px 0 22px; border-bottom: 1px solid #d7d1c5; background: rgba(252,250,246,.95); box-shadow: 0 1px 0 rgba(255,255,255,.8); }
    .brand-group { display: flex; align-items: center; gap: 22px; min-width: 0; }
    .brand { display: flex; align-items: center; gap: 10px; flex: 0 0 auto; }
    .mark { position: relative; display: grid; place-items: center; width: 32px; height: 32px; border: 1px solid #8e3d28; border-radius: 5px; background: var(--accent); color: #fffaf3; font-family: "Songti SC", "STSong", serif; font-size: 17px; line-height: 1; box-shadow: inset 0 0 0 2px rgba(255,255,255,.13), 0 2px 4px rgba(87,40,25,.16); }
    .mark::after { content: ""; position: absolute; inset: 4px; border: 1px solid rgba(255,255,255,.26); border-radius: 2px; }
    .brand-copy strong { display: block; color: #2d2821; font-family: "Songti SC", "STSong", serif; font-size: 17px; font-weight: 650; letter-spacing: .2em; line-height: 1.1; }
    .brand-copy span { display: block; margin-top: 3px; color: #a0998c; font-size: 8px; letter-spacing: .12em; }
    .project-path { display: flex; align-items: center; gap: 8px; min-width: 0; padding-left: 22px; border-left: 1px solid #ded8cd; color: #a49c8f; font-size: 10px; white-space: nowrap; }
    .project-path b { overflow: hidden; color: #5d554a; font-weight: 550; text-overflow: ellipsis; }
    .path-slash { color: #c3bbaf; }
    .version { padding: 2px 5px; border: 1px solid #ddd5c8; border-radius: 3px; color: #9b9285; font-size: 8px; }
    .top-actions { display: flex; align-items: center; gap: 9px; flex: 0 0 auto; }
    .save-state { display: flex; align-items: center; gap: 6px; margin-right: 4px; color: #918a7d; font-size: 9px; white-space: nowrap; }
    .live-dot { width: 5px; height: 5px; border-radius: 50%; background: #809276; box-shadow: 0 0 0 3px rgba(128,146,118,.1); }
    button { font: inherit; }
    .top-button { display: inline-flex; align-items: center; gap: 5px; height: 30px; padding: 0 10px; border: 1px solid #ddd6c9; border-radius: 5px; background: #fdfbf6; color: #70685c; font-size: 9px; cursor: pointer; transition: .15s ease; }
    .top-button:hover { border-color: #bfb4a3; color: #3d372e; background: white; }
    .top-button.primary { border-color: #39342d; background: #322e27; color: #fffdf8; }
    .top-button.primary:hover { background: #1f1c17; }
    .workspace { display: grid; grid-template-columns: 260px minmax(0, 1fr) 380px; flex: 1; min-height: 0; }
    chapter-rail, manuscript-editor, audit-console { min-height: 0; }
    .toast { position: fixed; z-index: 30; left: 50%; bottom: 24px; display: flex; align-items: center; gap: 15px; max-width: min(520px, calc(100vw - 30px)); padding: 11px 12px 11px 15px; border: 1px solid rgba(255,255,255,.12); border-radius: 7px; background: rgba(43,39,33,.96); color: #faf7ef; box-shadow: 0 10px 32px rgba(33,28,21,.22); transform: translate(-50%, 0); opacity: 1; transition: transform .22s ease, opacity .22s ease; }
    .toast[hidden] { display: flex; pointer-events: none; opacity: 0; transform: translate(-50%, 8px); }
    .toast-icon { display: grid; place-items: center; width: 22px; height: 22px; flex: 0 0 auto; border-radius: 50%; background: rgba(255,255,255,.1); color: #d9c5b3; }
    .toast-message { flex: 1; font-size: 10px; line-height: 1.5; }
    .toast-action { flex: 0 0 auto; padding: 3px 0; border: 0; border-bottom: 1px solid rgba(255,255,255,.55); background: none; color: #fffdf8; font-size: 9px; font-weight: 650; cursor: pointer; }
    .toast-close { display: grid; place-items: center; width: 22px; height: 22px; padding: 0; border: 0; border-radius: 50%; background: transparent; color: #aaa397; cursor: pointer; }
    .toast-close:hover { background: rgba(255,255,255,.08); color: white; }
    @media (max-width: 1280px) {
      .workspace { grid-template-columns: 238px minmax(0, 1fr) 356px; }
      .project-path { display: none; }
    }
    @media (max-width: 1050px) {
      .workspace { grid-template-columns: 220px minmax(0, 1fr) 336px; }
      .save-state { display: none; }
    }
    @media (max-width: 900px) {
      :host, .app { height: auto; min-height: 100vh; }
      .topbar { height: 56px; flex-basis: 56px; padding: 0 12px; }
      .brand-copy span, .top-button.export { display: none; }
      .brand-group { gap: 10px; }
      .workspace { display: block; }
      chapter-rail { display: block; }
      manuscript-editor { display: block; min-height: 70vh; }
      audit-console { display: block; min-height: 60vh; }
      .toast { bottom: 16px; }
    }
  </style>
  <div class="app">
    <header class="topbar">
      <div class="brand-group">
        <div class="brand">
          <span class="mark">校</span>
          <span class="brand-copy"><strong>校雠</strong><span>FOOTNOTE PROOFING DESK</span></span>
        </div>
        <div class="project-path">
          <span>散文集</span><span class="path-slash">/</span>
          <b>河山入纸</b><span class="version">校样 v3</span>
        </div>
      </div>
      <div class="top-actions">
        <span class="save-state"><span class="live-dot"></span><span class="save-copy">本地已保存</span></span>
        <button type="button" class="top-button export" data-action="export">${icon("down", 13)} 导出校本</button>
        <button type="button" class="top-button primary" data-action="reset">${icon("restore", 13)} 重置示例</button>
      </div>
    </header>
    <main class="workspace">
      <chapter-rail></chapter-rail>
      <manuscript-editor></manuscript-editor>
      <audit-console></audit-console>
    </main>
  </div>
  <div class="toast" role="status" hidden>
    <span class="toast-icon"></span>
    <span class="toast-message"></span>
    <button type="button" class="toast-action" hidden>撤销</button>
    <button type="button" class="toast-close" aria-label="关闭提示">×</button>
  </div>
`;

export class ManuscriptDesk extends HTMLElement {
  private desk = new DeskStore();
  private toastTimer: number | null = null;
  private lastToast: string | null = null;

  constructor() {
    super();
    this.attachShadow({ mode: "open" }).append(template.content.cloneNode(true));
    this.desk.addEventListener("change", () => this.refresh());
  }

  connectedCallback(): void {
    const rail = this.shadowRoot?.querySelector<ChapterRail>("chapter-rail");
    const editor =
      this.shadowRoot?.querySelector<ManuscriptEditor>("manuscript-editor");
    const audit = this.shadowRoot?.querySelector<AuditConsole>("audit-console");
    if (rail) rail.store = this.desk;
    if (editor) editor.store = this.desk;
    if (audit) audit.store = this.desk;
    this.refresh();

    this.shadowRoot?.addEventListener("click", (event) => {
      const target = (event.target as Element).closest<HTMLElement>("[data-action]");
      const action = target?.dataset.action;
      if (action === "reset") {
        if (window.confirm("重置后将恢复示例书稿的全部初始状态，确定继续吗？")) {
          this.desk.reset();
        }
      }
      if (action === "export") this.exportBook();
    });

    this.shadowRoot?.addEventListener("click", (event) => {
      const element = event.target as Element;
      if (element.closest("[data-toast-close]")) this.dismissToast();
      if (element.closest("[data-toast-undo]")) {
        this.desk.restoreMostRecentRemoval();
      }
    });

    this.shadowRoot
      ?.querySelector("audit-console")
      ?.addEventListener("locate-note", () => {
        this.shadowRoot
          ?.querySelector<ManuscriptEditor>("manuscript-editor")
          ?.focusSelectedCitation();
      });
  }

  private refresh(): void {
    const root = this.shadowRoot;
    if (!root) return;
    const state = this.desk.state;
    const savedCopy = root.querySelector(".save-copy");
    if (savedCopy) savedCopy.textContent = `本地已保存 · ${relativeTime(state.savedAt)}`;
    root.querySelector<ChapterRail>("chapter-rail")?.refresh();
    root.querySelector<ManuscriptEditor>("manuscript-editor")?.refresh();
    root.querySelector<AuditConsole>("audit-console")?.refresh();
    this.updateToast();
  }

  private updateToast(): void {
    const root = this.shadowRoot;
    const toast = root?.querySelector<HTMLElement>(".toast");
    if (!root || !toast) return;
    const message = this.desk.state.lastAction;
    if (!message) {
      toast.hidden = true;
      this.lastToast = null;
      return;
    }
    if (message === this.lastToast) return;
    this.lastToast = message;
    toast.hidden = false;
    const iconHost = toast.querySelector(".toast-icon");
    const messageEl = toast.querySelector(".toast-message");
    const undo = toast.querySelector<HTMLButtonElement>(".toast-action");
    if (iconHost) iconHost.innerHTML = icon("check", 12);
    if (messageEl) messageEl.textContent = message;
    const canUndo = message.startsWith("已移除正文引用");
    if (undo) {
      undo.hidden = !canUndo;
      undo.dataset.toastUndo = canUndo ? "true" : "";
    }
    const close = toast.querySelector<HTMLButtonElement>(".toast-close");
    if (close) close.dataset.toastClose = "true";
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.desk.dismissNotice(), 4800);
  }

  private dismissToast(): void {
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.desk.dismissNotice();
  }

  private exportBook(): void {
    const blob = new Blob([JSON.stringify(this.desk.state.book, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "河山入纸-脚注校样.json";
    link.click();
    URL.revokeObjectURL(url);
  }
}

if (!customElements.get("manuscript-desk")) {
  customElements.define("manuscript-desk", ManuscriptDesk);
}
