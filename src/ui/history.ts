import { icon } from "../icons";
import type { AppState } from "../store";
import type { Revision, RevisionKind } from "../types";
import { escapeHtml, formatDate, formatRelative } from "../utils";
import { pageHeader, renderStat, revisionIcon } from "./base";

const kindLabels: Record<RevisionKind, string> = {
  align: "来源合并",
  split: "段落拆分",
  merge: "段落合并",
  rebind: "说话人调整",
  proofread: "校对状态",
  edit: "文本修订",
  speaker: "说话人表",
  restore: "版本恢复"
};

function dateGroup(iso: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "short"
  }).format(new Date(iso));
}

function timeOnly(iso: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(new Date(iso));
}

function groupRevisions(revisions: Revision[]): Array<{ label: string; items: Revision[] }> {
  const groups: Array<{ label: string; items: Revision[] }> = [];
  revisions.forEach((revision) => {
    const label = dateGroup(revision.timestamp);
    const last = groups[groups.length - 1];
    if (last?.label === label) last.items.push(revision);
    else groups.push({ label, items: [revision] });
  });
  return groups;
}

function paragraphLabels(state: AppState, ids: string[]): string[] {
  return ids.slice(0, 4).map((id) => {
    const index = state.project.paragraphs.findIndex((paragraph) => paragraph.id === id);
    return index >= 0 ? `P${String(index + 1).padStart(2, "0")}` : "历史段落";
  });
}

function renderRevision(state: AppState, revision: Revision, index: number): string {
  const labels = [...new Set(paragraphLabels(state, revision.paragraphIds))];
  return `
    <article class="timeline-entry">
      <div class="timeline-marker kind-${revision.kind}">
        ${icon(revisionIcon(revision.kind))}
      </div>
      <div class="timeline-card">
        <div class="timeline-card-head">
          <div class="revision-title-wrap">
            <span class="revision-type">${kindLabels[revision.kind]}</span>
            <h3>${escapeHtml(revision.title)}</h3>
          </div>
          <div class="revision-time">
            <strong>${timeOnly(revision.timestamp)}</strong>
            <span>${index === 0 ? "最新" : formatRelative(revision.timestamp)}</span>
          </div>
        </div>
        <p class="revision-detail">${escapeHtml(revision.detail)}</p>
        <div class="revision-change">
          <span class="change-before">${escapeHtml(revision.before)}</span>
          ${icon("chevron")}
          <span class="change-after">${escapeHtml(revision.after)}</span>
        </div>
        <div class="timeline-card-foot">
          <div class="revision-paragraphs">
            <span>${icon("file")}影响范围</span>
            ${
              labels.length
                ? labels.map((label) => `<b>${label}</b>`).join("")
                : `<b>全项目</b>`
            }
          </div>
          <button class="restore-btn" type="button" data-action="restore-revision" data-revision-id="${revision.id}">
            ${icon("rotate")}恢复此版本之前
          </button>
        </div>
      </div>
    </article>
  `;
}

export function renderHistoryView(state: AppState): string {
  const revisions = state.project.revisions;
  const groups = groupRevisions(revisions);
  const splitCount = revisions.filter((revision) => revision.kind === "split").length;
  const rebindCount = revisions.filter((revision) => revision.kind === "rebind").length;
  const latest = revisions[0];
  return `
    ${pageHeader({
      eyebrow: "审计留痕 / REVISION LOG",
      title: "修订历史",
      description: "每一次拆分、合并、说话人重绑和校对标记都会生成一条本地记录。历史版本可恢复，恢复动作本身也会留痕。",
      badge: `<i></i>${revisions.length} 条记录`,
      actions: `
        <button class="btn btn-outline" type="button" data-action="export-history">${icon("download")}导出修订日志</button>
        <button class="btn btn-primary" type="button" data-view="align">${icon("arrowLeft")}返回编辑</button>
      `
    })}

    <section class="stat-strip">
      ${renderStat({
        label: "累计调整",
        value: revisions.length,
        suffix: "次",
        note: latest ? `最近更新 ${formatRelative(latest.timestamp)}` : "等待第一次人工调整",
        iconName: "history",
        tone: "blue"
      })}
      ${renderStat({
        label: "边界调整",
        value: splitCount,
        suffix: "次拆分",
        note: "拆分采用句子移动，不产生副本",
        iconName: "scissors",
        tone: "amber"
      })}
      ${renderStat({
        label: "说话人重绑",
        value: rebindCount,
        suffix: "次",
        note: "校对状态与说话人字段相互独立",
        iconName: "speaker",
        tone: "green"
      })}
      ${renderStat({
        label: "历史快照",
        value: revisions.length,
        suffix: "份",
        note: "仅保存在浏览器 localStorage",
        iconName: "shield"
      })}
    </section>

    <div class="history-layout">
      <section class="history-main">
        <div class="history-heading">
          <div>
            <span class="section-kicker">CHRONOLOGICAL LOG</span>
            <h2>全部人工调整</h2>
          </div>
          <span class="history-live"><i></i>实时写入本地</span>
        </div>
        ${
          revisions.length
            ? `<div class="timeline">${groups
                .map(
                  (group) => `
                    <div class="timeline-group">
                      <div class="timeline-date">
                        <span>${group.label}</span>
                        <b>${group.items.length} 条</b>
                      </div>
                      ${group.items
                        .map((revision) =>
                          renderRevision(state, revision, revisions.indexOf(revision))
                        )
                        .join("")}
                    </div>`
                )
                .join("")}</div>`
            : `<div class="empty-state history-empty">
                ${icon("history")}
                <h3>还没有人工调整</h3>
                <p>回到编辑页拆分、合并或重新绑定说话人，记录会自动出现在这里。</p>
                <button class="btn btn-primary" type="button" data-view="align">开始编辑</button>
              </div>`
        }
      </section>

      <aside class="history-aside">
        <section class="audit-card">
          <span class="section-kicker">AUDIT TRAIL</span>
          <h3>每次调整都可追溯</h3>
          <p>历史记录不做自动清理。每次操作同时保存操作前快照，方便回看和恢复。</p>
          <div class="audit-list">
            <div>${icon("checkCircle")}<span><strong>操作前快照</strong><small>段落、说话人与来源完整保留</small></span></div>
            <div>${icon("checkCircle")}<span><strong>状态独立</strong><small>重绑说话人不影响校对状态</small></span></div>
            <div>${icon("checkCircle")}<span><strong>结构防重</strong><small>拆段只移动唯一句子 ID</small></span></div>
            <div>${icon("checkCircle")}<span><strong>纯本地</strong><small>历史记录不离开当前浏览器</small></span></div>
          </div>
        </section>
        ${
          latest
            ? `<section class="latest-card">
              <div class="latest-card-head">
                <span class="latest-mark kind-${latest.kind}">${icon(revisionIcon(latest.kind))}</span>
                <span>当前版本</span>
              </div>
              <strong>${escapeHtml(latest.title)}</strong>
              <p>${escapeHtml(latest.detail)}</p>
              <div class="latest-meta">
                <span>${icon("clock")}${formatDate(latest.timestamp)}</span>
                <span>${icon("file")}${state.project.paragraphs.length} 段</span>
              </div>
            </section>`
            : ""
        }
        <div class="retention-note">
          ${icon("info")}
          <p>浏览器清理站点数据会移除本地历史。重要项目请定期导出 JSON 备份。</p>
        </div>
      </aside>
    </div>
  `;
}
