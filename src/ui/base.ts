import { icon } from "../icons";
import { projectProgress, projectStats } from "../project";
import type { AppState } from "../store";
import type { Paragraph, Speaker, ViewName } from "../types";
import { escapeHtml, formatRelative, percent } from "../utils";

export const viewLabels: Record<ViewName, string> = {
  align: "对齐编辑",
  sources: "来源与合并",
  history: "修订历史",
  speakers: "说话人表"
};

const navItems: Array<{ id: ViewName; icon: string; label: string; hint: string }> = [
  { id: "align", icon: "align", label: "对齐编辑", hint: "段落与说话人" },
  { id: "sources", icon: "layers", label: "来源与合并", hint: "三份素材" },
  { id: "history", icon: "history", label: "修订历史", hint: "人工调整记录" },
  { id: "speakers", icon: "users", label: "说话人表", hint: "身份与角色" }
];

export function findSpeaker(state: AppState, speakerId: string): Speaker | undefined {
  return state.project.speakers.find((speaker) => speaker.id === speakerId);
}

export function findParagraph(state: AppState, id: string | null): Paragraph | undefined {
  return id ? state.project.paragraphs.find((paragraph) => paragraph.id === id) : undefined;
}

export function speakerAvatar(speaker: Speaker | undefined, small = false): string {
  const color = speaker?.color ?? "#8B8A84";
  return `<span class="speaker-avatar${small ? " is-small" : ""}" style="--speaker-color:${color}">${escapeHtml(speaker?.initials ?? "?")}</span>`;
}

export function renderTopbar(state: AppState): string {
  const stats = projectStats(state.project);
  return `
    <header class="topbar">
      <a class="brand" href="#" data-action="go-align" aria-label="声迹首页">
        <span class="brand-mark">${icon("wave")}</span>
        <span class="brand-type"><strong>声迹</strong><small>ORAL HISTORY STUDIO</small></span>
      </a>
      <span class="topbar-rule"></span>
      <button class="project-switcher" type="button" data-action="project-menu">
        <span class="project-monogram">潮</span>
        <span class="project-copy">
          <strong>${escapeHtml(state.project.title)}</strong>
          <small>${escapeHtml(state.project.collection)}</small>
        </span>
        ${icon("down", "project-chevron")}
      </button>
      <div class="topbar-actions">
        <span class="local-pill" title="所有数据只保存在此浏览器">
          ${icon("shield")}
          <span>仅存本机</span>
        </span>
        <span class="save-state"><i></i>已自动保存</span>
        <button class="btn btn-quiet" type="button" data-action="open-import">
          ${icon("import")}<span>导入素材</span>
        </button>
        <button class="btn btn-primary" type="button" data-action="open-export">
          ${icon("export")}<span>导出校订稿</span>
        </button>
        <button class="icon-btn top-more" type="button" data-action="open-project-menu" aria-label="更多项目操作">
          ${icon("more")}
        </button>
      </div>
    </header>
    <div class="mobile-progress" aria-hidden="true">
      <span style="width:${stats.progress}%"></span>
    </div>
  `;
}

function sourceHealth(state: AppState): number {
  const first = state.project.paragraphs[0];
  if (!first) return 0;
  return Math.round(
    (first.confidence * 100 + Math.min(100, 78 + state.project.sources.final.length * 2)) / 2
  );
}

export function renderSidebar(state: AppState): string {
  const stats = projectStats(state.project);
  const health = sourceHealth(state);
  return `
    <aside class="sidebar">
      <div class="sidebar-inner">
        <div class="sidebar-section-label">工作区</div>
        <nav class="main-nav" aria-label="工作区导航">
          ${navItems
            .map((item) => {
              const active = state.view === item.id;
              const badge =
                item.id === "history"
                  ? `${stats.revisions}`
                  : item.id === "align"
                    ? `${stats.progress}%`
                    : "";
              return `
                <button class="nav-item${active ? " is-active" : ""}" type="button" data-view="${item.id}">
                  <span class="nav-icon">${icon(item.icon)}</span>
                  <span class="nav-copy"><strong>${item.label}</strong><small>${item.hint}</small></span>
                  ${badge ? `<span class="nav-badge">${badge}</span>` : ""}
                </button>`;
            })
            .join("")}
        </nav>

        <div class="sidebar-rule"></div>
        <div class="sidebar-section-label">素材健康度</div>
        <div class="source-health">
          <div class="health-head">
            <span>三份来源</span>
            <strong>${health}%</strong>
          </div>
          <div class="health-track"><span style="width:${health}%"></span></div>
          <div class="health-list">
            <div><i class="dot amber"></i><span>自动转录</span><b>${state.project.sources.asr.length} 条</b></div>
            <div><i class="dot green"></i><span>最终校对</span><b>${state.project.sources.final.length} 段</b></div>
            <div><i class="dot blue"></i><span>说话人表</span><b>${state.project.speakers.length} 人</b></div>
          </div>
        </div>

        <div class="sidebar-rule"></div>
        <div class="recent-block">
          <div class="section-row">
            <div class="sidebar-section-label">最近调整</div>
            <button class="text-btn" type="button" data-view="history">全部</button>
          </div>
          <div class="recent-list">
            ${
              state.project.revisions.slice(0, 3).map((revision) => `
                <button class="recent-item" type="button" data-view="history">
                  <span class="recent-icon kind-${revision.kind}">${icon(revisionIcon(revision.kind))}</span>
                  <span><strong>${escapeHtml(revision.title)}</strong><small>${formatRelative(revision.timestamp)}</small></span>
                </button>`).join("") ||
              `<p class="muted-small">还没有人工调整</p>`
            }
          </div>
        </div>
      </div>
      <div class="sidebar-bottom">
        <div class="privacy-note">
          <div class="privacy-icon">${icon("lock")}</div>
          <div>
            <strong>数据留在此设备</strong>
            <p>不上传云端，不调用模型 API</p>
          </div>
        </div>
        <div class="sidebar-foot-line">
          <span><i class="online-dot"></i>本地工作区</span>
          <button class="text-btn" type="button" data-action="open-reset">重置</button>
        </div>
      </div>
    </aside>
  `;
}

export function revisionIcon(kind: string): string {
  const map: Record<string, string> = {
    align: "spark",
    split: "scissors",
    merge: "merge",
    rebind: "speaker",
    proofread: "checkCircle",
    edit: "edit",
    speaker: "users",
    restore: "rotate"
  };
  return map[kind] ?? "history";
}

export function renderShell(state: AppState, content: string): string {
  return `
    <div class="app-shell">
      ${renderTopbar(state)}
      ${renderSidebar(state)}
      <main class="main-content" id="main-content">${content}</main>
    </div>
  `;
}

export function pageHeader(options: {
  eyebrow: string;
  title: string;
  description: string;
  badge?: string;
  actions?: string;
}): string {
  return `
    <div class="page-header">
      <div class="page-heading">
        <div class="eyebrow">${escapeHtml(options.eyebrow)}</div>
        <div class="title-row">
          <h1>${escapeHtml(options.title)}</h1>
          ${options.badge ? `<span class="title-badge">${options.badge}</span>` : ""}
        </div>
        <p>${options.description}</p>
      </div>
      ${options.actions ? `<div class="page-actions">${options.actions}</div>` : ""}
    </div>
  `;
}

export function progressRing(value: number, size = 44): string {
  const radius = size / 2 - 3;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (value / 100) * circumference;
  return `
    <span class="progress-ring" style="--ring-size:${size}px">
      <svg viewBox="0 0 ${size} ${size}" aria-hidden="true">
        <circle class="ring-track" cx="${size / 2}" cy="${size / 2}" r="${radius}"></circle>
        <circle class="ring-value" cx="${size / 2}" cy="${size / 2}" r="${radius}"
          stroke-dasharray="${circumference}" stroke-dashoffset="${offset}"></circle>
      </svg>
      <b>${value}%</b>
    </span>
  `;
}

export function confidenceClass(value: number): "high" | "medium" | "low" {
  if (value >= 0.76) return "high";
  if (value >= 0.52) return "medium";
  return "low";
}

export function renderStat({
  label,
  value,
  suffix,
  note,
  iconName,
  tone
}: {
  label: string;
  value: string | number;
  suffix?: string;
  note: string;
  iconName: string;
  tone?: "amber" | "green" | "blue";
}): string {
  return `
    <div class="stat-card ${tone ? `tone-${tone}` : ""}">
      <div class="stat-top"><span>${label}</span><span class="stat-icon">${icon(iconName)}</span></div>
      <div class="stat-value">${value}${suffix ? `<small>${suffix}</small>` : ""}</div>
      <div class="stat-note">${note}</div>
    </div>
  `;
}

export function projectProgressLabel(state: AppState): string {
  return percent(projectProgress(state.project) / 100);
}
