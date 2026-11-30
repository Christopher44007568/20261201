import {
  asrSourceText,
  finalSourceText,
  speakerSourceText
} from "../exporters";
import { icon } from "../icons";
import { paragraphProofread } from "../project";
import type { AppState } from "../store";
import type { Revision } from "../types";
import { escapeHtml, formatDate, percent } from "../utils";
import { findParagraph, findSpeaker, revisionIcon, speakerAvatar } from "./base";

export type ModalType =
  | "import"
  | "export"
  | "preview-source"
  | "edit-paragraph"
  | "add-speaker"
  | "restore"
  | "reset"
  | "project";

export interface ModalState {
  type: ModalType;
  paragraphId?: string;
  revisionId?: string;
  source?: "asr" | "final" | "speakers";
}

function modalFrame(options: {
  kicker: string;
  title: string;
  description: string;
  body: string;
  footer?: string;
  wide?: boolean;
}): string {
  return `
    <div class="modal-layer" data-action="close-modal">
      <div class="modal ${options.wide ? "modal-wide" : ""}" role="dialog" aria-modal="true" aria-labelledby="modal-title" data-modal-panel>
        <header class="modal-header">
          <div>
            <span class="modal-kicker">${options.kicker}</span>
            <h2 id="modal-title">${options.title}</h2>
            <p>${options.description}</p>
          </div>
          <button class="modal-close" type="button" data-action="close-modal" aria-label="关闭">${icon("close")}</button>
        </header>
        <div class="modal-body">${options.body}</div>
        ${options.footer ? `<footer class="modal-footer">${options.footer}</footer>` : ""}
      </div>
    </div>
  `;
}

export function renderImportModal(state: AppState): string {
  const { project } = state;
  const sourceField = (
    kind: "asr" | "final" | "speakers",
    iconName: string,
    label: string,
    filename: string,
    content: string,
    hint: string,
    accept: string
  ): string => `
    <section class="import-source">
      <div class="import-source-head">
        <span class="import-source-icon">${icon(iconName)}</span>
        <div>
          <strong>${label}</strong>
          <small class="import-filename" data-filename-for="${kind}">${escapeHtml(filename)}</small>
        </div>
        <label class="file-pick">
          ${icon("import")}选择文件
          <input type="file" accept="${accept}" data-file-for="${kind}" />
        </label>
      </div>
      <textarea class="source-textarea" name="${kind}" id="import-${kind}" spellcheck="false" aria-label="${label}文本">${escapeHtml(content)}</textarea>
      <p class="import-hint">${hint}</p>
    </section>
  `;
  return modalFrame({
    kicker: "LOCAL MERGE",
    title: "导入并重新合并",
    description: "可上传文件或直接粘贴文本。读取与对齐全部在当前浏览器内完成。",
    wide: true,
    body: `
      <form id="import-form" data-form="import">
        <div class="import-notice">
          <span>${icon("shield")}</span>
          <p><strong>不会上传任何内容。</strong>重新合并会用新素材替换当前段落，并保留既有修订记录；旧版本仍可从历史恢复。</p>
        </div>
        <div class="import-grid">
          ${sourceField(
            "asr",
            "wave",
            "自动切分转录",
            project.sources.asrFile,
            asrSourceText(project),
            "支持「[时码] 姓名：内容」格式，也支持无时码的行。",
            ".txt,.md,text/plain"
          )}
          ${sourceField(
            "final",
            "checkCircle",
            "最终校对版",
            project.sources.finalFile,
            finalSourceText(project),
            "每行一个校订段落，建议使用「姓名：内容」格式。",
            ".txt,.md,text/plain"
          )}
          ${sourceField(
            "speakers",
            "users",
            "说话人表",
            project.sources.speakerFile,
            speakerSourceText(project),
            "CSV 表头：姓名,角色,别名,颜色。仅前三列也可用。",
            ".csv,.tsv,.txt,text/csv,text/plain"
          )}
        </div>
        <div class="merge-explainer">
          <div><span>1</span><p><strong>解析</strong><small>按行与标点建立句子</small></p></div>
          ${icon("chevron")}
          <div><span>2</span><p><strong>对齐</strong><small>文本相似度寻找来源</small></p></div>
          ${icon("chevron")}
          <div><span>3</span><p><strong>绑定</strong><small>按说话人表匹配身份</small></p></div>
          ${icon("chevron")}
          <div><span>4</span><p><strong>留痕</strong><small>写入本地修订记录</small></p></div>
        </div>
      </form>
    `,
    footer: `
      <span class="footer-note">${icon("lock")}文件只在本地读取</span>
      <span class="footer-spacer"></span>
      <button class="btn btn-quiet" type="button" data-action="close-modal">取消</button>
      <button class="btn btn-primary" type="submit" form="import-form">${icon("rotate")}开始合并</button>
    `
  });
}

export function renderExportModal(state: AppState): string {
  const project = state.project;
  const reviewed = project.paragraphs.filter(paragraphProofread).length;
  return modalFrame({
    kicker: "EXPORT",
    title: "导出校订稿",
    description: "选择适合后续整理或归档的格式。文件直接生成并下载到本机。",
    body: `
      <div class="export-summary">
        <span class="export-project-mark">${icon("file")}</span>
        <div>
          <strong>${escapeHtml(project.title)}</strong>
          <p>${project.paragraphs.length} 个段落 · ${project.speakers.length} 位说话人 · ${reviewed}/${project.paragraphs.length} 段已校对</p>
        </div>
        <span class="export-local">${icon("lock")}本地生成</span>
      </div>
      <div class="export-options">
        <button class="export-option is-featured" type="button" data-action="export-format" data-format="markdown">
          <span class="export-format-icon">MD</span>
          <span><strong>Markdown 校订稿</strong><small>含说话人、时码与校对状态，适合编辑归档</small></span>
          ${icon("download")}
        </button>
        <button class="export-option" type="button" data-action="export-format" data-format="text">
          <span class="export-format-icon">TXT</span>
          <span><strong>纯文本转录</strong><small>干净的分段文本，保留待校对标记</small></span>
          ${icon("download")}
        </button>
        <button class="export-option" type="button" data-action="export-format" data-format="json">
          <span class="export-format-icon">JSON</span>
          <span><strong>完整项目备份</strong><small>含句子、说话人、来源与全部修订快照</small></span>
          ${icon("download")}
        </button>
      </div>
      <div class="export-tip">
        ${icon("info")}
        <p><strong>建议同时导出 JSON。</strong>文本稿便于阅读和发表，JSON 备份可在另一台设备上恢复完整校对状态与修订历史。</p>
      </div>
    `,
    footer: `
      <span class="footer-note">${icon("shield")}不经过服务器</span>
      <span class="footer-spacer"></span>
      <button class="btn btn-quiet" type="button" data-action="close-modal">取消</button>
    `
  });
}

function sourceTabs(active: string): string {
  const tabs = [
    { id: "asr", label: "自动转录", iconName: "wave" },
    { id: "final", label: "最终校对版", iconName: "checkCircle" },
    { id: "speakers", label: "说话人表", iconName: "users" }
  ];
  return `
    <div class="source-tabs">
      ${tabs
        .map(
          (tab) =>
            `<button class="${active === tab.id ? "is-active" : ""}" type="button" data-action="preview-source" data-source="${tab.id}">${icon(tab.iconName)}${tab.label}</button>`
        )
        .join("")}
    </div>
  `;
}

function renderAsrPreview(state: AppState): string {
  const usedIds = new Set(
    state.project.paragraphs
      .filter((paragraph) => paragraph.sourceParagraphIds.length > 0)
      .flatMap((paragraph) => paragraph.sentences.flatMap((sentence) => sentence.sourceSegmentIds))
  );
  return `
    <div class="preview-table-wrap">
      <table class="preview-table">
        <thead><tr><th>时间码</th><th>说话人</th><th>原文</th><th>合并状态</th></tr></thead>
        <tbody>
          ${state.project.sources.asr
            .map(
              (segment) => `
              <tr>
                <td><span class="timecode">${escapeHtml(segment.time || "--:--")}</span></td>
                <td>${escapeHtml(segment.speakerName)}</td>
                <td>${escapeHtml(segment.text)}</td>
                <td><span class="coverage-status ${usedIds.has(segment.id) ? "is-matched" : "is-unmatched"}"><i></i>${usedIds.has(segment.id) ? "已对齐" : "待确认"}</span></td>
              </tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderFinalPreview(state: AppState): string {
  return `
    <div class="preview-paragraphs">
      ${state.project.sources.final
        .map(
          (paragraph, index) => `
          <article>
            <span>${String(index + 1).padStart(2, "0")}</span>
            <div><strong>${escapeHtml(paragraph.speakerName)}</strong><p>${escapeHtml(paragraph.text)}</p></div>
          </article>`
        )
        .join("")}
    </div>
  `;
}

function renderSpeakerPreview(state: AppState): string {
  return `
    <div class="preview-speakers">
      ${state.project.speakers
        .map(
          (speaker) => `
          <div class="preview-speaker-row">
            ${speakerAvatar(speaker)}
            <div><strong>${escapeHtml(speaker.name)}</strong><span>${escapeHtml(speaker.role)}</span></div>
            <span class="speaker-alias">${escapeHtml(speaker.note || "无别名")}</span>
            <span class="speaker-color-chip" style="--speaker-color:${speaker.color}">${speaker.color}</span>
          </div>`
        )
        .join("")}
    </div>
  `;
}

export function renderSourcePreviewModal(state: AppState, source = "asr"): string {
  const titles = {
    asr: ["自动切分转录", state.project.sources.asrFile],
    final: ["最终校对版", state.project.sources.finalFile],
    speakers: ["说话人表", state.project.sources.speakerFile]
  } as const;
  const active = (source in titles ? source : "asr") as keyof typeof titles;
  const [title, file] = titles[active];
  const body =
    active === "asr"
      ? renderAsrPreview(state)
      : active === "final"
        ? renderFinalPreview(state)
        : renderSpeakerPreview(state);
  return modalFrame({
    kicker: "SOURCE VIEWER",
    title,
    description: `${escapeHtml(file)} · 只读预览。重新导入可修改并触发合并。`,
    wide: true,
    body: `${sourceTabs(active)}${body}`,
    footer: `
      <span class="footer-note">${icon("shield")}本地来源 · 只读</span>
      <span class="footer-spacer"></span>
      <button class="btn btn-quiet" type="button" data-action="download-source" data-source="${active}">${icon("download")}下载原文</button>
      <button class="btn btn-primary" type="button" data-action="open-import">${icon("import")}导入新素材</button>
    `
  });
}

export function renderEditParagraphModal(state: AppState, paragraphId: string): string {
  const paragraph = findParagraph(state, paragraphId);
  if (!paragraph) return "";
  const speaker = findSpeaker(state, paragraph.speakerId);
  return modalFrame({
    kicker: "TEXT REVISION",
    title: "编辑段落文本",
    description: `P${String(state.project.paragraphs.indexOf(paragraph) + 1).padStart(2, "0")} · ${escapeHtml(speaker?.name ?? "未绑定")} · ${paragraph.sentences.length} 个句子`,
    wide: true,
    body: `
      <form id="edit-paragraph-form" data-form="edit-paragraph" data-paragraph-id="${paragraph.id}">
        <div class="edit-warning">
          ${icon("info")}
          <p>修改句子会将该句自动转为待校对，并生成一条文本修订记录。拆分边界仍需关闭此窗口后使用「拆分段」。</p>
        </div>
        <div class="sentence-editor-list">
          ${paragraph.sentences
            .map(
              (sentence, index) => `
              <label class="sentence-editor">
                <span class="sentence-editor-index">${String(index + 1).padStart(2, "0")}</span>
                <span class="sentence-editor-field">
                  <span class="sentence-editor-meta">
                    <b>句子 ${index + 1}</b>
                    <span class="${sentence.proofread ? "is-verified" : "is-pending"}">${sentence.proofread ? "已校对" : "待校对"}</span>
                  </span>
                  <textarea name="sentence:${sentence.id}" rows="2" spellcheck="false">${escapeHtml(sentence.text)}</textarea>
                </span>
              </label>`
            )
            .join("")}
        </div>
      </form>
    `,
    footer: `
      <span class="footer-note">${icon("history")}保存后写入本地修订历史</span>
      <span class="footer-spacer"></span>
      <button class="btn btn-quiet" type="button" data-action="close-modal">取消</button>
      <button class="btn btn-primary" type="submit" form="edit-paragraph-form">${icon("check")}保存修订</button>
    `
  });
}

export function renderAddSpeakerModal(): string {
  const colors = ["#B45F3C", "#3F7168", "#5F6F8F", "#8A7A5C", "#8D5B7A", "#4F7B56"];
  return modalFrame({
    kicker: "SPEAKER DIRECTORY",
    title: "新增说话人",
    description: "补录声音身份后，可在任意段落中通过说话人下拉框重新绑定。",
    body: `
      <form id="add-speaker-form" data-form="add-speaker" class="speaker-form">
        <div class="field-row">
          <label class="form-field">
            <span>姓名 <b>*</b></span>
            <input name="name" type="text" required maxlength="24" placeholder="例如：王秀兰" />
          </label>
          <label class="form-field">
            <span>角色</span>
            <select name="role">
              <option>讲述者</option>
              <option>访谈者</option>
              <option>同行者</option>
              <option>文本标注</option>
              <option>翻译者</option>
              <option>待确认</option>
            </select>
          </label>
        </div>
        <label class="form-field">
          <span>别名 / 身份备注</span>
          <input name="note" type="text" maxlength="80" placeholder="多个别名用 | 分隔，例如：王阿姨|秀兰" />
          <small>别名会用于导入说话人表时自动匹配。</small>
        </label>
        <fieldset class="color-field">
          <legend>身份颜色</legend>
          <div class="color-options">
            ${colors
              .map(
                (color, index) => `
                <label style="--swatch:${color}">
                  <input type="radio" name="color" value="${color}" ${index === 0 ? "checked" : ""} />
                  <span></span>
                </label>`
              )
              .join("")}
          </div>
        </fieldset>
      </form>
    `,
    footer: `
      <span class="footer-note">${icon("info")}新增后可随时重新绑定段落</span>
      <span class="footer-spacer"></span>
      <button class="btn btn-quiet" type="button" data-action="close-modal">取消</button>
      <button class="btn btn-primary" type="submit" form="add-speaker-form">${icon("plus")}添加说话人</button>
    `
  });
}

function renderRestoreModal(revision: Revision, currentCount: number): string {
  return modalFrame({
    kicker: "RESTORE SNAPSHOT",
    title: "恢复历史版本",
    description: "恢复会替换当前段落、说话人与来源，但不会删除任何修订记录。",
    body: `
      <div class="restore-summary">
        <span class="restore-icon kind-${revision.kind}">${icon(revisionIcon(revision.kind))}</span>
        <div>
          <span class="revision-type">${escapeHtml(revision.title)}</span>
          <h3>${escapeHtml(revision.detail)}</h3>
          <p>${formatDate(revision.timestamp)} · 快照含 ${revision.snapshot.paragraphs.length} 个段落 · ${revision.snapshot.speakers.length} 位说话人</p>
        </div>
      </div>
      <div class="restore-flow">
        <div><span>当前</span><strong>${currentCount} 段</strong><small>即将被替换</small></div>
        ${icon("chevron")}
        <div class="is-target"><span>恢复目标</span><strong>${revision.snapshot.paragraphs.length} 段</strong><small>此操作之前的状态</small></div>
      </div>
      <div class="edit-warning is-warning">
        ${icon("info")}
        <p>恢复操作本身也会写入一条新的修订记录，你仍然可以再次撤回。</p>
      </div>
    `,
    footer: `
      <span class="footer-note">${icon("history")}修订记录不会被清空</span>
      <span class="footer-spacer"></span>
      <button class="btn btn-quiet" type="button" data-action="close-modal">取消</button>
      <button class="btn btn-primary" type="button" data-action="confirm-restore" data-revision-id="${revision.id}">${icon("rotate")}确认恢复</button>
    `
  });
}

export function renderResetModal(): string {
  return modalFrame({
    kicker: "RESET WORKSPACE",
    title: "重置本地工作区",
    description: "这会移除当前浏览器中的项目与全部修订记录，并重新载入示例口述史。",
    body: `
      <div class="danger-panel">
        <span>${icon("info")}</span>
        <div><strong>此操作无法撤销</strong><p>建议先导出 JSON 备份。重置只影响此浏览器，不会影响任何原始文件。</p></div>
      </div>
    `,
    footer: `
      <span class="footer-note">${icon("lock")}只清理本地数据</span>
      <span class="footer-spacer"></span>
      <button class="btn btn-quiet" type="button" data-action="close-modal">取消</button>
      <button class="btn btn-danger" type="button" data-action="confirm-reset">重置工作区</button>
    `
  });
}

export function renderProjectModal(state: AppState): string {
  const project = state.project;
  const progress = Math.round(
    (project.paragraphs.reduce(
      (sum, paragraph) => sum + paragraph.sentences.filter((sentence) => sentence.proofread).length,
      0
    ) /
      (project.paragraphs.reduce((sum, paragraph) => sum + paragraph.sentences.length, 0) || 1)) *
      100
  );
  return modalFrame({
    kicker: "PROJECT",
    title: project.title,
    description: `${project.collection} · ${project.location}`,
    body: `
      <div class="project-overview">
        <div class="project-big-mark">潮</div>
        <div class="project-overview-copy">
          <dl>
            <div><dt>讲述者</dt><dd>${escapeHtml(project.narrator)}</dd></div>
            <div><dt>访谈者</dt><dd>${escapeHtml(project.interviewer)}</dd></div>
            <div><dt>录音日期</dt><dd>${escapeHtml(project.recordedOn)}</dd></div>
            <div><dt>校对进度</dt><dd>${percent(progress / 100)}</dd></div>
          </dl>
          <div class="project-progress-track"><span style="width:${progress}%"></span></div>
        </div>
      </div>
      <div class="project-menu-list">
        <button type="button" data-action="export-project-backup">${icon("download")}<span><strong>导出项目备份</strong><small>保存完整 JSON 与修订快照</small></span>${icon("chevron")}</button>
        <button type="button" data-action="open-import">${icon("import")}<span><strong>导入三份素材</strong><small>重新解析并合并</small></span>${icon("chevron")}</button>
        <button type="button" data-action="open-reset" class="is-danger">${icon("rotate")}<span><strong>重置工作区</strong><small>清除本地数据并载入示例</small></span>${icon("chevron")}</button>
      </div>
    `,
    footer: `
      <span class="footer-note">${icon("shield")}本地项目 · 最后保存 ${formatDate(project.updatedAt)}</span>
      <span class="footer-spacer"></span>
      <label class="btn btn-quiet backup-pick">
        ${icon("file")}导入备份
        <input type="file" accept=".json,application/json" data-project-restore />
      </label>
      <button class="btn btn-quiet" type="button" data-action="close-modal">关闭</button>
    `
  });
}

export function renderModal(state: AppState, modal: ModalState): string {
  switch (modal.type) {
    case "import":
      return renderImportModal(state);
    case "export":
      return renderExportModal(state);
    case "preview-source":
      return renderSourcePreviewModal(state, modal.source);
    case "edit-paragraph":
      return modal.paragraphId ? renderEditParagraphModal(state, modal.paragraphId) : "";
    case "add-speaker":
      return renderAddSpeakerModal();
    case "restore": {
      const revision = state.project.revisions.find((item) => item.id === modal.revisionId);
      return revision ? renderRestoreModal(revision, state.project.paragraphs.length) : "";
    }
    case "reset":
      return renderResetModal();
    case "project":
      return renderProjectModal(state);
  }
}
