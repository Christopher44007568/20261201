import { icon } from "../icons";
import { paragraphProofread } from "../project";
import type { AppState } from "../store";
import { escapeHtml, percent } from "../utils";
import { pageHeader, renderStat, speakerAvatar } from "./base";

export function renderSpeakersView(state: AppState): string {
  const speakerStats = state.project.speakers.map((speaker) => {
    const paragraphs = state.project.paragraphs.filter(
      (paragraph) => paragraph.speakerId === speaker.id
    );
    const sentences = paragraphs.reduce((total, paragraph) => total + paragraph.sentences.length, 0);
    const reviewed = paragraphs.reduce(
      (total, paragraph) => total + paragraph.sentences.filter((sentence) => sentence.proofread).length,
      0
    );
    return {
      speaker,
      paragraphs,
      sentences,
      reviewed,
      progress: sentences ? Math.round((reviewed / sentences) * 100) : 0,
      verified: paragraphs.filter(paragraphProofread).length
    };
  });
  const totalParagraphs = state.project.paragraphs.length;
  const boundParagraphs = state.project.paragraphs.filter((paragraph) =>
    state.project.speakers.some((speaker) => speaker.id === paragraph.speakerId)
  ).length;
  return `
    ${pageHeader({
      eyebrow: "身份索引 / SPEAKER TABLE",
      title: "说话人表",
      description: "把说话人身份与原始录音、转录分段解耦维护。重新绑定只修改段落归属，不会改变已有校对状态。",
      badge: `<i></i>${state.project.speakers.length} 位说话人`,
      actions: `
        <button class="btn btn-outline" type="button" data-action="preview-source" data-source="speakers">${icon("file")}查看来源表</button>
        <button class="btn btn-primary" type="button" data-action="open-add-speaker">${icon("plus")}新增说话人</button>
      `
    })}

    <section class="stat-strip">
      ${renderStat({
        label: "已登记身份",
        value: state.project.speakers.length,
        suffix: "人",
        note: "含讲述者、访谈者与标注",
        iconName: "users",
        tone: "blue"
      })}
      ${renderStat({
        label: "已绑定段落",
        value: boundParagraphs,
        suffix: `/${totalParagraphs}`,
        note: boundParagraphs === totalParagraphs ? "所有段落均已绑定" : "存在未绑定段落",
        iconName: "speaker",
        tone: "green"
      })}
      ${renderStat({
        label: "讲述者",
        value: state.project.speakers.filter((speaker) => speaker.role.includes("讲述")).length,
        suffix: "人",
        note: "口述内容的主要来源",
        iconName: "wave",
        tone: "amber"
      })}
      ${renderStat({
        label: "重绑记录",
        value: state.project.revisions.filter((revision) => revision.kind === "rebind").length,
        suffix: "次",
        note: "校对状态均被完整保留",
        iconName: "history"
      })}
    </section>

    <div class="speaker-grid">
      ${speakerStats
        .map(
          ({ speaker, paragraphs, sentences, progress, verified }) => `
          <article class="speaker-card" style="--speaker-color:${speaker.color}">
            <div class="speaker-card-top">
              ${speakerAvatar(speaker)}
              <span class="speaker-role-pill">${escapeHtml(speaker.role)}</span>
              <button class="icon-btn" type="button" data-action="filter-speaker" data-speaker-id="${speaker.id}" aria-label="筛选${speaker.name}的段落">
                ${icon("more")}
              </button>
            </div>
            <h2>${escapeHtml(speaker.name)}</h2>
            <p class="speaker-note">${escapeHtml(speaker.note || "暂无别名或身份备注")}</p>
            <div class="speaker-metrics">
              <div><strong>${paragraphs.length}</strong><span>段落</span></div>
              <div><strong>${sentences}</strong><span>句子</span></div>
              <div><strong>${verified}</strong><span>已校对</span></div>
            </div>
            <div class="speaker-progress">
              <div><span>校对完成度</span><strong>${progress}%</strong></div>
              <span class="speaker-progress-track"><i style="width:${progress}%"></i></span>
            </div>
            <button class="speaker-open" type="button" data-action="filter-speaker" data-speaker-id="${speaker.id}">
              查看 ${paragraphs.length} 个段落 ${icon("chevron")}
            </button>
          </article>`
        )
        .join("")}
      <button class="add-speaker-card" type="button" data-action="open-add-speaker">
        <span>${icon("plus")}</span>
        <strong>新增说话人</strong>
        <p>补录访谈中尚未登记的声音</p>
      </button>
    </div>

    <div class="speaker-detail-layout">
      <section class="content-card binding-card">
        <div class="card-heading">
          <div>
            <span class="section-kicker">BINDING MAP</span>
            <h2>段落绑定分布</h2>
            <p>说话人是独立字段。点击任意一行可回到对齐台，只筛选该说话人的内容。</p>
          </div>
          <button class="btn btn-quiet" type="button" data-view="align">${icon("align")}前往对齐台</button>
        </div>
        <div class="binding-table-wrap">
          <table class="binding-table">
            <thead>
              <tr><th>说话人</th><th>角色</th><th>段落</th><th>句子</th><th>校对覆盖</th><th></th></tr>
            </thead>
            <tbody>
              ${speakerStats
                .map(
                  ({ speaker, paragraphs, sentences, reviewed, progress }) => `
                  <tr data-action="filter-speaker" data-speaker-id="${speaker.id}" tabindex="0">
                    <td>
                      <span class="table-person">
                        <i style="--speaker-color:${speaker.color}">${escapeHtml(speaker.initials)}</i>
                        <span><strong>${escapeHtml(speaker.name)}</strong><small>${escapeHtml(speaker.note)}</small></span>
                      </span>
                    </td>
                    <td><span class="soft-tag">${escapeHtml(speaker.role)}</span></td>
                    <td><strong>${paragraphs.length}</strong></td>
                    <td>${sentences}</td>
                    <td>
                      <span class="inline-progress"><i style="width:${progress}%"></i></span>
                      <span>${reviewed}/${sentences}</span>
                    </td>
                    <td>${icon("chevron")}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </section>

      <aside class="speaker-aside">
        <section class="speaker-rule-card">
          <span class="section-kicker">STATE CONTRACT</span>
          <h3>重绑不重置校对</h3>
          <p>校对状态保存在每条句子中，说话人只作为段落级引用。绑定关系变化不会修改任何 <code>proofread</code> 值。</p>
          <div class="state-diagram">
            <span class="state-node">${icon("speaker")}说话人 ID</span>
            <span class="state-plus">+</span>
            <span class="state-node">${icon("checkCircle")}校对状态</span>
            <span class="state-equals">=</span>
            <span class="state-node accent">可独立变更</span>
          </div>
        </section>
        <section class="project-meta-card">
          <span class="section-kicker">PROJECT META</span>
          <h3>项目档案</h3>
          <dl>
            <div><dt>项目</dt><dd>${escapeHtml(state.project.title)}</dd></div>
            <div><dt>讲述者</dt><dd>${escapeHtml(state.project.narrator)}</dd></div>
            <div><dt>访谈者</dt><dd>${escapeHtml(state.project.interviewer)}</dd></div>
            <div><dt>地点</dt><dd>${escapeHtml(state.project.location)}</dd></div>
            <div><dt>录音日期</dt><dd>${escapeHtml(state.project.recordedOn)}</dd></div>
            <div><dt>整体校对</dt><dd>${percent(state.project.paragraphs.length ? speakerStats.reduce((sum, item) => sum + item.reviewed, 0) / (speakerStats.reduce((sum, item) => sum + item.sentences, 0) || 1) : 0)}</dd></div>
          </dl>
        </section>
      </aside>
    </div>
  `;
}
