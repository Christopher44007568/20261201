import { icon } from "../icons";
import {
  paragraphProofread,
  paragraphReviewedCount,
  projectProgress,
  projectStats
} from "../project";
import type { AppState } from "../store";
import type { Paragraph, Revision } from "../types";
import {
  escapeHtml,
  formatRelative,
  normalizeText,
  percent
} from "../utils";
import {
  confidenceClass,
  findParagraph,
  findSpeaker,
  pageHeader,
  progressRing,
  renderStat,
  revisionIcon,
  speakerAvatar
} from "./base";

export function filteredParagraphs(state: AppState): Paragraph[] {
  const query = normalizeText(state.filters.query);
  return state.project.paragraphs.filter((paragraph) => {
    const speaker = findSpeaker(state, paragraph.speakerId);
    const text = paragraph.sentences.map((sentence) => sentence.text).join("");
    const matchesQuery =
      !query ||
      normalizeText(`${text}${speaker?.name ?? ""}${speaker?.role ?? ""}${paragraph.startTime}`).includes(
        query
      );
    const matchesSpeaker =
      state.filters.speakerId === "all" || paragraph.speakerId === state.filters.speakerId;
    const verified = paragraphProofread(paragraph);
    const matchesStatus =
      state.filters.status === "all" ||
      (state.filters.status === "review" && !verified) ||
      (state.filters.status === "proofread" && verified);
    return matchesQuery && matchesSpeaker && matchesStatus;
  });
}

function sourceSegments(state: AppState, paragraph: Paragraph) {
  const ids = [...new Set(paragraph.sentences.flatMap((sentence) => sentence.sourceSegmentIds))];
  return ids
    .map((id) => state.project.sources.asr.find((segment) => segment.id === id))
    .filter((segment): segment is NonNullable<typeof segment> => Boolean(segment));
}

function renderSpeakerSelect(state: AppState, paragraph: Paragraph): string {
  return `
    <div class="speaker-control">
      ${speakerAvatar(findSpeaker(state, paragraph.speakerId))}
      <label class="sr-only" for="speaker-${paragraph.id}">重新绑定说话人</label>
      <select id="speaker-${paragraph.id}" class="speaker-select" data-action="rebind" data-paragraph-id="${paragraph.id}">
        ${state.project.speakers
          .map(
            (speaker) =>
              `<option value="${speaker.id}"${speaker.id === paragraph.speakerId ? " selected" : ""}>${escapeHtml(speaker.name)}</option>`
          )
          .join("")}
      </select>
      ${icon("down", "select-chevron")}
      <span class="speaker-role">${escapeHtml(findSpeaker(state, paragraph.speakerId)?.role ?? "待绑定")}</span>
    </div>
  `;
}

function renderSentences(paragraph: Paragraph): string {
  return paragraph.sentences
    .map(
      (sentence, index) => `
        <span class="sentence${sentence.proofread ? "" : " is-unverified"}" data-sentence-id="${sentence.id}">
          <span class="sentence-number">${index + 1}</span>${escapeHtml(sentence.text)}
        </span>`
    )
    .join("");
}

function renderSplitPanel(paragraph: Paragraph): string {
  return `
    <div class="split-panel">
      <div class="split-heading">
        <span class="split-title">${icon("scissors")}选择新的段落边界</span>
        <span>点击分隔线建立新段 · 句子不会被复制</span>
      </div>
      <div class="split-sentences">
        ${paragraph.sentences
          .map(
            (sentence, index) => `
              <div class="split-sentence">
                <span class="split-index">${String(index + 1).padStart(2, "0")}</span>
                <p>${escapeHtml(sentence.text)}</p>
              </div>
              ${
                index < paragraph.sentences.length - 1
                  ? `<button class="split-boundary" type="button" data-action="split" data-paragraph-id="${paragraph.id}" data-boundary="${index + 1}">
                      <span></span><b>${icon("scissors")}从下一句前切分</b><span></span>
                    </button>`
                  : ""
              }`
          )
          .join("")}
      </div>
    </div>
  `;
}

function renderParagraphCard(
  state: AppState,
  paragraph: Paragraph,
  index: number
): string {
  const speaker = findSpeaker(state, paragraph.speakerId);
  const verified = paragraphProofread(paragraph);
  const reviewed = paragraphReviewedCount(paragraph);
  const selected = state.selectedParagraphId === paragraph.id;
  const splitOpen = state.splitModeId === paragraph.id;
  const next = state.project.paragraphs[state.project.paragraphs.indexOf(paragraph) + 1];
  const canMerge = Boolean(next && next.speakerId === paragraph.speakerId);
  const segments = sourceSegments(state, paragraph);
  const confidence = confidenceClass(paragraph.confidence);
  return `
    <article class="paragraph-card${selected ? " is-selected" : ""}${verified ? "" : " needs-review"}"
      data-action="select-paragraph" data-paragraph-id="${paragraph.id}" tabindex="0"
      style="--speaker-color:${speaker?.color ?? "#8B8A84"}">
      <div class="paragraph-rail">
        <span class="paragraph-index">${String(index + 1).padStart(2, "0")}</span>
        <span class="rail-line"></span>
        <span class="paragraph-time">${escapeHtml(paragraph.startTime || "--:--")}</span>
      </div>
      <div class="paragraph-body">
        <header class="paragraph-head">
          ${renderSpeakerSelect(state, paragraph)}
          <div class="paragraph-meta">
            <span class="match-chip ${confidence}" title="自动转录与校订文本的文本相似度">
              <i></i>对齐 ${percent(paragraph.confidence)}
            </span>
            <button class="proof-chip ${verified ? "is-verified" : "is-pending"}" type="button"
              data-action="toggle-proofread" data-paragraph-id="${paragraph.id}"
              title="切换整段校对状态">
              ${icon(verified ? "checkCircle" : "clock")}
              ${verified ? "已校对" : reviewed > 0 ? "校对中" : "待校对"}
            </button>
          </div>
        </header>
        <div class="paragraph-prose">${renderSentences(paragraph)}</div>
        <footer class="paragraph-foot">
          <div class="paragraph-info">
            <span>${paragraph.sentences.length} 句</span>
            <i></i>
            <span>${segments.length} 条 ASR</span>
            ${paragraph.issue ? `<span class="issue-mini">${icon("info")}来源需确认</span>` : ""}
          </div>
          <div class="paragraph-actions">
            <button class="mini-action${splitOpen ? " is-active" : ""}" type="button"
              data-action="toggle-split" data-paragraph-id="${paragraph.id}">
              ${icon("scissors")}${splitOpen ? "收起切分" : "拆分段"}
            </button>
            <button class="mini-action" type="button" data-action="merge"
              data-paragraph-id="${paragraph.id}" ${canMerge ? "" : "disabled"}
              title="${canMerge ? "与下一段合并" : "下一段说话人不同，请先统一说话人"}">
              ${icon("merge")}合并下段
            </button>
            <button class="mini-action" type="button" data-action="edit-paragraph" data-paragraph-id="${paragraph.id}">
              ${icon("edit")}编辑文本
            </button>
          </div>
        </footer>
        ${splitOpen ? renderSplitPanel(paragraph) : ""}
      </div>
    </article>
  `;
}

function renderFilters(state: AppState, count: number): string {
  return `
    <div class="editor-toolbar">
      <div class="search-field">
        ${icon("search")}
        <input id="paragraph-search" type="search" value="${escapeHtml(state.filters.query)}"
          placeholder="搜索句子或说话人" data-filter="query" autocomplete="off" />
        <kbd>/</kbd>
      </div>
      <div class="filter-select-wrap">
        <span class="mini-label">说话人</span>
        <select class="filter-select" data-filter="speaker" aria-label="按说话人筛选">
          <option value="all">全部说话人</option>
          ${state.project.speakers
            .map(
              (speaker) =>
                `<option value="${speaker.id}"${state.filters.speakerId === speaker.id ? " selected" : ""}>${escapeHtml(speaker.name)}</option>`
            )
            .join("")}
        </select>
        ${icon("down", "select-chevron")}
      </div>
      <div class="status-tabs" role="group" aria-label="按校对状态筛选">
        <button class="${state.filters.status === "all" ? "is-active" : ""}" type="button" data-status-filter="all">全部</button>
        <button class="${state.filters.status === "review" ? "is-active" : ""}" type="button" data-status-filter="review">待校对</button>
        <button class="${state.filters.status === "proofread" ? "is-active" : ""}" type="button" data-status-filter="proofread">已校对</button>
      </div>
      <span class="filter-count">${count} 段</span>
    </div>
  `;
}

function renderInspectorRevision(revision: Revision): string {
  return `
    <div class="inspector-revision">
      <span class="revision-kind kind-${revision.kind}">${icon(revisionIcon(revision.kind))}</span>
      <span><strong>${escapeHtml(revision.title)}</strong><small>${formatRelative(revision.timestamp)}</small></span>
    </div>
  `;
}

function renderInspector(state: AppState): string {
  const paragraph = findParagraph(state, state.selectedParagraphId) ?? state.project.paragraphs[0];
  if (!paragraph) {
    return `<aside class="inspector"><div class="empty-inspector">${icon("align")}<p>选择一个段落查看对齐依据</p></div></aside>`;
  }
  const speaker = findSpeaker(state, paragraph.speakerId);
  const segments = sourceSegments(state, paragraph);
  const sourceText =
    segments.map((segment) => segment.text).join(" ") || "此段没有匹配到自动转录片段。";
  const finalText = paragraph.sentences.map((sentence) => sentence.text).join("");
  const revisions = state.project.revisions
    .filter((revision) => revision.paragraphIds.includes(paragraph.id))
    .slice(0, 2);
  const fallbackRevisions = state.project.revisions.slice(0, 2);
  const shownRevisions = revisions.length ? revisions : fallbackRevisions;
  const index = state.project.paragraphs.indexOf(paragraph) + 1;
  return `
    <aside class="inspector">
      <div class="inspector-header">
        <div>
          <span class="inspector-kicker">ALIGNMENT INSPECTOR</span>
          <h2>对齐依据</h2>
        </div>
        <span class="inspector-index">P${String(index).padStart(2, "0")}</span>
      </div>

      <div class="inspector-person">
        ${speakerAvatar(speaker)}
        <div>
          <strong>${escapeHtml(speaker?.name ?? "未绑定")}</strong>
          <span>${escapeHtml(speaker?.role ?? "待确认")} · ${escapeHtml(speaker?.note ?? "无备注")}</span>
        </div>
        <span class="inspector-time">${icon("clock")}${escapeHtml(paragraph.startTime || "--:--")}</span>
      </div>

      <div class="source-stack">
        <div class="source-card asr-source">
          <div class="source-title">
            <span>${icon("wave")}自动转录</span>
            <small>ASR · ${segments.length} 条</small>
          </div>
          <p>${escapeHtml(sourceText)}</p>
        </div>
        <div class="source-link">
          <span></span><b>${icon("down")}已按语义对齐</b><span></span>
        </div>
        <div class="source-card final-source">
          <div class="source-title">
            <span>${icon("checkCircle")}最终校对</span>
            <small>${paragraph.sentences.length} 句</small>
          </div>
          <p>${escapeHtml(finalText)}</p>
        </div>
      </div>

      <div class="confidence-panel">
        <div class="confidence-copy">
          <span>文本一致度</span>
          <strong>${percent(paragraph.confidence)}</strong>
        </div>
        ${progressRing(Math.round(paragraph.confidence * 100), 48)}
      </div>

      ${
        paragraph.issue
          ? `<div class="inspector-alert">${icon("info")}<div><strong>需要人工确认</strong><p>${escapeHtml(paragraph.issue)}</p></div></div>`
          : `<div class="inspector-ok">${icon("checkCircle")}<span>边界与说话人匹配正常</span></div>`
      }

      <div class="inspector-section">
        <div class="section-row">
          <h3>此段修订</h3>
          <button class="text-btn" type="button" data-view="history">查看全部</button>
        </div>
        <div class="inspector-revisions">
          ${
            shownRevisions.map(renderInspectorRevision).join("") ||
            `<p class="muted-small">此段还没有单独的人工修订。</p>`
          }
        </div>
      </div>

      <div class="inspector-tip">
        ${icon("spark")}
        <p><strong>拆分不会复制句子。</strong>边界建立后，每个句子 ID 只属于一个段落，相邻段落不会重复收录。</p>
      </div>
    </aside>
  `;
}

export function renderAlignView(state: AppState): string {
  const stats = projectStats(state.project);
  const progress = projectProgress(state.project);
  const paragraphs = filteredParagraphs(state);
  const activeSelection = state.selectedParagraphId ?? state.project.paragraphs[0]?.id ?? null;
  const displayState: AppState = { ...state, selectedParagraphId: activeSelection };
  return `
    ${pageHeader({
      eyebrow: `${escapeHtml(state.project.collection)} / ${escapeHtml(state.project.narrator)}`,
      title: "段落对齐",
      description: "把自动分段、最终校订与说话人表叠合为一份可追溯的定稿。每次人工调整都会写入本地修订记录。",
      badge: `<i></i>本地草稿`,
      actions: `
        <button class="btn btn-outline" type="button" data-view="sources">${icon("layers")}查看素材</button>
        <button class="btn btn-primary" type="button" data-action="open-export">${icon("export")}导出校订稿</button>
      `
    })}

    <section class="stat-strip" aria-label="项目概览">
      ${renderStat({
        label: "对齐段落",
        value: stats.paragraphs,
        suffix: "段",
        note: `来自 ${state.project.sources.asr.length} 条自动转录`,
        iconName: "align",
        tone: "blue"
      })}
      ${renderStat({
        label: "待完成校对",
        value: stats.review,
        suffix: "段",
        note: stats.review ? "建议在导出前逐段确认" : "全部段落校对完成",
        iconName: "clock",
        tone: "amber"
      })}
      <div class="stat-card stat-progress">
        <div class="stat-top"><span>校对进度</span><span class="stat-icon">${icon("checkCircle")}</span></div>
        <div class="stat-value">${progress}<small>%</small></div>
        <div class="stat-note progress-note">
          <span class="stat-progress-track"><i style="width:${progress}%"></i></span>
          <span>${stats.proofread}/${stats.paragraphs} 段</span>
        </div>
      </div>
      ${renderStat({
        label: "人工修订",
        value: stats.revisions,
        suffix: "次",
        note: "拆分、重绑与校对均已留痕",
        iconName: "history"
      })}
    </section>

    <div class="editor-layout">
      <section class="editor-column">
        ${renderFilters(state, paragraphs.length)}
        <div class="paragraph-list" id="paragraph-list">
          ${
            paragraphs
              .map((paragraph, index) =>
                renderParagraphCard(displayState, paragraph, index)
              )
              .join("") ||
            `<div class="empty-state">
              ${icon("search")}
              <h3>没有匹配的段落</h3>
              <p>试试清除搜索词，或切换校对状态筛选。</p>
              <button class="btn btn-outline" type="button" data-action="clear-filters">清除筛选</button>
            </div>`
          }
        </div>
        <div class="editor-footnote">
          ${icon("lock")}
          <span>编辑内容会自动保存在当前浏览器。关闭页面不会丢失。</span>
          <span class="footnote-spacer"></span>
          <kbd>⌘</kbd><span>+</span><kbd>S</kbd><span>立即保存</span>
        </div>
      </section>
      ${renderInspector(displayState)}
    </div>
  `;
}
