import { icon } from "../icons.ts";
import type { DeskStore } from "../store.ts";
import { escapeHtml } from "./shared.ts";

const template = document.createElement("template");
template.innerHTML = `
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    :host { display: block; min-height: 0; background: #f5f2ea; border-right: 1px solid var(--line); }
    .rail { display: flex; flex-direction: column; height: 100%; min-height: 0; }
    .book { padding: 25px 20px 18px; border-bottom: 1px solid var(--line); }
    .eyebrow { display: flex; align-items: center; gap: 7px; margin-bottom: 13px; color: var(--ink-faint); font-size: 11px; font-weight: 650; letter-spacing: .13em; }
    .eyebrow::before { content: ""; width: 16px; height: 1px; background: var(--accent); }
    .book-line { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
    h2 { margin: 0; font-family: "Songti SC", "STSong", "Noto Serif CJK SC", serif; font-size: 24px; font-weight: 650; letter-spacing: .08em; color: #28231d; }
    .book-meta { margin: 7px 0 0; color: var(--ink-soft); font-size: 12px; line-height: 1.65; }
    .seal { display: grid; place-items: center; width: 30px; height: 30px; flex: 0 0 auto; border: 1px solid #c7ad9f; border-radius: 4px; color: var(--accent); font-family: "Songti SC", serif; font-size: 12px; transform: rotate(2deg); }
    .nav { padding: 18px 12px 12px; overflow-y: auto; min-height: 0; }
    .nav-head { display: flex; align-items: center; justify-content: space-between; padding: 0 8px 9px; color: var(--ink-faint); font-size: 10px; font-weight: 700; letter-spacing: .14em; }
    .chapters { display: grid; gap: 3px; }
    button { font: inherit; }
    .chapter { position: relative; width: 100%; display: grid; grid-template-columns: 27px 1fr auto; align-items: start; gap: 9px; padding: 11px 9px 12px; border: 0; border-radius: 7px; background: transparent; text-align: left; cursor: pointer; color: var(--ink-soft); transition: background .16s ease, color .16s ease; }
    .chapter:hover { background: rgba(255,255,255,.65); color: var(--ink); }
    .chapter.active { color: var(--ink); background: #fffdf8; box-shadow: 0 1px 0 rgba(51,42,30,.04), inset 0 0 0 1px rgba(167,71,43,.12); }
    .chapter.active::before { content: ""; position: absolute; left: -3px; top: 12px; bottom: 12px; width: 2px; border-radius: 3px; background: var(--accent); }
    .numeral { padding-top: 1px; font-family: "Songti SC", "STSong", serif; font-size: 12px; color: #b1a99a; }
    .chapter.active .numeral { color: var(--accent); }
    .chapter-title { display: block; font-family: "Songti SC", "STSong", "Noto Serif CJK SC", serif; font-size: 14px; font-weight: 650; letter-spacing: .04em; }
    .chapter-kicker { display: block; margin-top: 4px; color: #a19a8e; font-size: 10px; letter-spacing: .04em; }
    .status { display: flex; align-items: center; gap: 4px; min-width: 18px; justify-content: flex-end; margin-top: 2px; }
    .issue-dot { display: inline-flex; align-items: center; justify-content: center; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; background: var(--accent-soft); color: var(--accent-dark); font-size: 9px; font-weight: 700; }
    .clean { color: #73806a; }
    .progress { margin: 8px 16px 14px; padding: 13px 13px 12px; border: 1px solid #ded8cc; border-radius: 8px; background: rgba(255,255,255,.55); }
    .progress-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 9px; font-size: 11px; color: var(--ink-soft); }
    .progress-top strong { color: var(--ink); font-size: 12px; }
    .bar { height: 4px; border-radius: 4px; overflow: hidden; background: #e2ddd2; }
    .bar > span { display: block; height: 100%; border-radius: inherit; background: var(--olive); transition: width .3s ease; }
    .progress-caption { margin-top: 7px; color: #958d80; font-size: 10px; line-height: 1.5; }
    .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1px; margin: 0 16px 16px; border-radius: 7px; overflow: hidden; background: #ded9ce; }
    .stat { padding: 9px 5px; background: #f5f2ea; text-align: center; }
    .stat b { display: block; font-family: "Songti SC", serif; font-size: 16px; font-weight: 600; }
    .stat span { display: block; margin-top: 2px; color: var(--ink-faint); font-size: 9px; }
    .stat.bad b { color: var(--accent); }
    .footer { margin-top: auto; display: flex; align-items: center; gap: 7px; padding: 12px 20px; border-top: 1px solid var(--line); color: #989185; font-size: 10px; }
    .footer svg { flex: 0 0 auto; }
    @media (max-width: 900px) {
      :host { border-right: 0; border-bottom: 1px solid var(--line); }
      .rail { display: block; }
      .book { padding: 14px 16px; }
      .book-meta, .seal, .eyebrow, .progress, .stats, .footer { display: none; }
      h2 { font-size: 19px; }
      .nav { padding: 8px 12px 10px; overflow-x: auto; }
      .nav-head { display: none; }
      .chapters { display: flex; gap: 7px; }
      .chapter { width: auto; min-width: 132px; padding: 8px 10px; border: 1px solid transparent; }
      .chapter.active { border-color: rgba(167,71,43,.16); }
      .chapter.active::before, .chapter-kicker { display: none; }
    }
  </style>
  <aside class="rail" aria-label="章节导航">
    <section class="book">
      <div class="eyebrow">当前校本</div>
      <div class="book-line">
        <div>
          <h2>${escapeHtml("河山入纸")}</h2>
          <p class="book-meta">沈砚秋 · 散文集<br />校样第三稿</p>
        </div>
        <span class="seal">校<br />雠</span>
      </div>
    </section>
    <nav class="nav">
      <div class="nav-head"><span>章节</span><span class="nav-total"></span></div>
      <div class="chapters"></div>
    </nav>
    <section class="progress"></section>
    <section class="stats"></section>
    <div class="footer">${icon("save", 13)}<span>仅保存在此浏览器 · 自动保存</span></div>
  </aside>
`;

export class ChapterRail extends HTMLElement {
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
    const state = this.desk.state;
    const scan = this.desk.scan;
    const chapters = state.book.chapters;
    const totalIssues = scan.issues.length;
    const chapterList = root.querySelector(".chapters");
    const navTotal = root.querySelector(".nav-total");
    if (navTotal) navTotal.textContent = `${chapters.length} 章`;
    if (chapterList) {
      chapterList.innerHTML = chapters
        .map((chapter) => {
          const count = scan.issues.filter((issue) => issue.chapterId === chapter.id).length;
          const citations = scan.citations.filter(
            (citation) => citation.chapterId === chapter.id,
          ).length;
          return `
            <button class="chapter ${chapter.id === state.selectedChapterId ? "active" : ""}"
              data-chapter="${chapter.id}"
              aria-current="${chapter.id === state.selectedChapterId ? "page" : "false"}">
              <span class="numeral">${chapter.indexLabel.slice(-1)}</span>
              <span>
                <span class="chapter-title">${escapeHtml(chapter.title)}</span>
                <span class="chapter-kicker">${escapeHtml(chapter.kicker)} · ${citations} 处引用</span>
              </span>
              <span class="status">
                ${
                  count
                    ? `<span class="issue-dot" title="${count} 个待处理问题">${count}</span>`
                    : `<span class="clean" title="本章通过">${icon("check", 14)}</span>`
                }
              </span>
            </button>`;
        })
        .join("");
    }

    const total = Math.max(1, scan.citations.length + totalIssues);
    const progress = Math.round((scan.citations.length / total) * 100);
    const progressEl = root.querySelector(".progress");
    if (progressEl) {
      progressEl.innerHTML = `
        <div class="progress-top"><strong>全书校对</strong><span>${scan.citations.length} / ${total}</span></div>
        <div class="bar"><span style="width:${progress}%"></span></div>
        <div class="progress-caption">${totalIssues ? `尚有 ${totalIssues} 项需要确认` : "全部引用已完成校对"}</div>
      `;
    }

    const statCounts = {
      orphan: scan.issues.filter((issue) => issue.kind === "orphan-reference").length,
      duplicate: scan.issues.filter((issue) => issue.kind === "duplicate-number").length,
      missing: scan.issues.filter((issue) => issue.kind === "missing-text").length,
    };
    const stats = root.querySelector(".stats");
    if (stats) {
      stats.innerHTML = `
        <div class="stat ${statCounts.orphan ? "bad" : ""}"><b>${statCounts.orphan}</b><span>孤立引用</span></div>
        <div class="stat ${statCounts.duplicate ? "bad" : ""}"><b>${statCounts.duplicate}</b><span>重复编号</span></div>
        <div class="stat ${statCounts.missing ? "bad" : ""}"><b>${statCounts.missing}</b><span>缺失说明</span></div>
      `;
    }
  }

  connectedCallback(): void {
    this.shadowRoot?.addEventListener("click", (event) => {
      const target = (event.target as Element).closest<HTMLElement>("[data-chapter]");
      if (!target || !this.desk) return;
      this.desk.selectChapter(target.dataset.chapter ?? "");
    });
  }
}

if (!customElements.get("chapter-rail")) {
  customElements.define("chapter-rail", ChapterRail);
}
