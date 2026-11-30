import { icon } from "../icons";
import type { AppState } from "../store";
import { escapeHtml, formatDate, percent } from "../utils";
import { pageHeader, renderStat } from "./base";

function sourceCard(options: {
  kind: string;
  iconName: string;
  kicker: string;
  title: string;
  filename: string;
  count: string;
  detail: string;
  tone: string;
  source: string;
}): string {
  return `
    <article class="source-file-card tone-${options.tone}">
      <div class="source-file-top">
        <span class="source-file-icon">${icon(options.iconName)}</span>
        <span class="source-type">${options.kicker}</span>
        <button class="icon-btn" type="button" data-action="preview-source" data-source="${options.source}" aria-label="查看${options.title}">
          ${icon("eye")}
        </button>
      </div>
      <h3>${escapeHtml(options.title)}</h3>
      <p class="source-filename">${icon("file")}${escapeHtml(options.filename)}</p>
      <div class="source-file-bottom">
        <strong>${options.count}</strong>
        <span>${options.detail}</span>
      </div>
      <button class="source-open" type="button" data-action="preview-source" data-source="${options.source}">
        查看全文 ${icon("chevron")}
      </button>
    </article>
  `;
}

function renderPipeline(state: AppState): string {
  const { sources, paragraphs } = state.project;
  const matched = paragraphs.reduce(
    (total, paragraph) => total + paragraph.sentences.filter((sentence) => sentence.sourceSegmentIds.length).length,
    0
  );
  const sentences = paragraphs.reduce((total, paragraph) => total + paragraph.sentences.length, 0);
  const coverage = sentences ? Math.round((matched / sentences) * 100) : 0;
  return `
    <section class="merge-hero">
      <div class="merge-hero-copy">
        <span class="hero-kicker">${icon("spark")}MERGE WORKFLOW</span>
        <h2>三份素材，一条可核验的叙事线</h2>
        <p>自动转录提供时间与原始语音，最终校订版提供确定文本，说话人表负责身份绑定。合并时以句子为单位建立对应关系。</p>
        <div class="hero-actions">
          <button class="btn btn-primary" type="button" data-action="open-import">${icon("rotate")}重新导入并合并</button>
          <span>上次合并 · ${formatDate(sources.importedAt)}</span>
        </div>
      </div>
      <div class="pipeline-visual" aria-label="素材合并流程">
        <div class="pipeline-inputs">
          <div class="pipe-source amber"><span>${icon("wave")}</span><b>自动转录</b><small>${sources.asr.length} 条</small></div>
          <div class="pipe-source green"><span>${icon("checkCircle")}</span><b>最终校订</b><small>${sources.final.length} 段</small></div>
          <div class="pipe-source blue"><span>${icon("users")}</span><b>说话人表</b><small>${state.project.speakers.length} 人</small></div>
        </div>
        <div class="pipeline-wires" aria-hidden="true"><i></i><i></i><i></i></div>
        <div class="pipeline-core">
          ${icon("align")}
          <span>语义对齐</span>
          <strong>${coverage}%</strong>
        </div>
        <div class="pipeline-output">
          <span class="pipeline-output-icon">${icon("file")}</span>
          <span><b>${paragraphs.length} 个可编辑段落</b><small>${sentences} 句 · 全部保留来源</small></span>
        </div>
      </div>
    </section>
  `;
}

function renderSourceCoverage(state: AppState): string {
  const { asr, final } = state.project.sources;
  const usedIds = new Set(
    state.project.paragraphs
      .filter((paragraph) => paragraph.sourceParagraphIds.length > 0)
      .flatMap((paragraph) => paragraph.sentences.flatMap((sentence) => sentence.sourceSegmentIds))
  );
  return `
    <section class="content-card coverage-card">
      <div class="card-heading">
        <div>
          <span class="section-kicker">SOURCE COVERAGE</span>
          <h2>自动转录对照</h2>
          <p>灰点为未被校订文本直接引用的自动分段，合并时保留供人工判断。</p>
        </div>
        <div class="coverage-legend">
          <span><i class="legend-dot matched"></i>已对齐</span>
          <span><i class="legend-dot unmatched"></i>待确认</span>
        </div>
      </div>
      <div class="asr-table-wrap">
        <table class="asr-table">
          <thead>
            <tr><th>时间</th><th>说话人</th><th>自动转录原文</th><th>状态</th></tr>
          </thead>
          <tbody>
            ${asr
              .map((segment, index) => {
                const matched = usedIds.has(segment.id);
                return `
                  <tr class="${matched ? "" : "is-unmatched"}">
                    <td><span class="timecode">${escapeHtml(segment.time || `${index + 1}`)}</span></td>
                    <td>${escapeHtml(segment.speakerName)}</td>
                    <td><p>${escapeHtml(segment.text)}</p></td>
                    <td>
                      <span class="coverage-status ${matched ? "is-matched" : "is-unmatched"}">
                        <i></i>${matched ? "已对齐" : "待确认"}
                      </span>
                    </td>
                  </tr>`;
              })
              .join("")}
          </tbody>
        </table>
      </div>
      <div class="table-footer">
        <span>${asr.length} 条自动转录 · ${final.length} 个校订段落</span>
        <span>${usedIds.size} 条已建立句子映射</span>
      </div>
    </section>
  `;
}

function renderRules(): string {
  const rules = [
    {
      number: "01",
      iconName: "spark",
      title: "句子指纹",
      text: "最终校订文本按标点切句，为每句分配稳定 ID，再回查自动转录中的最佳匹配。"
    },
    {
      number: "02",
      iconName: "scissors",
      title: "移动而非复制",
      text: "拆分段落时只移动句子引用。一个句子 ID 永远只属于一个段落，从结构上避免邻段重复。"
    },
    {
      number: "03",
      iconName: "speaker",
      title: "身份与校对分离",
      text: "说话人绑定是独立字段。重新绑定只改 speakerId，不会重置段落的校对状态。"
    },
    {
      number: "04",
      iconName: "history",
      title: "本地修订快照",
      text: "每次人工调整保存操作前后内容与状态快照；可回看，也可从历史版本恢复。"
    }
  ];
  return `
    <section class="rules-section">
      <div class="section-heading">
        <div>
          <span class="section-kicker">MERGE RULES</span>
          <h2>这套对齐器如何工作</h2>
        </div>
        <span class="rules-note">${icon("shield")}全程在浏览器内完成</span>
      </div>
      <div class="rules-grid">
        ${rules
          .map(
            (rule) => `
            <article class="rule-card">
              <span class="rule-number">${rule.number}</span>
              <span class="rule-icon">${icon(rule.iconName)}</span>
              <h3>${rule.title}</h3>
              <p>${rule.text}</p>
            </article>`
          )
          .join("")}
      </div>
    </section>
  `;
}

export function renderSourcesView(state: AppState): string {
  const { sources, speakers, paragraphs } = state.project;
  const matched = paragraphs.reduce(
    (total, paragraph) => total + paragraph.sentences.filter((sentence) => sentence.sourceSegmentIds.length).length,
    0
  );
  const sentences = paragraphs.reduce((total, paragraph) => total + paragraph.sentences.length, 0);
  return `
    ${pageHeader({
      eyebrow: "素材管线 / SOURCES",
      title: "来源与合并",
      description: "检查三份来源的解析结果与对齐覆盖。所有文件只在本页读取，不会离开浏览器。",
      badge: `<i></i>3 份本地来源`,
      actions: `
        <button class="btn btn-outline" type="button" data-action="preview-source" data-source="speakers">${icon("users")}检查说话人</button>
        <button class="btn btn-primary" type="button" data-action="open-import">${icon("import")}导入并重新合并</button>
      `
    })}

    <section class="stat-strip source-stats">
      ${renderStat({
        label: "来源文件",
        value: 3,
        suffix: "份",
        note: "文本与说话人表",
        iconName: "file",
        tone: "blue"
      })}
      ${renderStat({
        label: "自动转录",
        value: sources.asr.length,
        suffix: "条",
        note: `覆盖 ${sources.asr.filter((segment) => segment.time).length} 个时间码`,
        iconName: "wave",
        tone: "amber"
      })}
      ${renderStat({
        label: "校订段落",
        value: sources.final.length,
        suffix: "段",
        note: `${sentences} 个原子句`,
        iconName: "checkCircle",
        tone: "green"
      })}
      ${renderStat({
        label: "映射覆盖",
        value: sentences ? Math.round((matched / sentences) * 100) : 0,
        suffix: "%",
        note: `${matched}/${sentences} 句建立来源映射`,
        iconName: "align"
      })}
    </section>

    ${renderPipeline(state)}

    <div class="source-files-grid">
      ${sourceCard({
        kind: "asr",
        iconName: "wave",
        kicker: "AUTO TRANSCRIPT",
        title: "自动切分转录",
        filename: sources.asrFile,
        count: `${sources.asr.length} 条分段`,
        detail: "带时间码的 ASR 初稿",
        tone: "amber",
        source: "asr"
      })}
      ${sourceCard({
        kind: "final",
        iconName: "checkCircle",
        kicker: "FINAL PROOFREAD",
        title: "最终校对版",
        filename: sources.finalFile,
        count: `${sources.final.length} 个段落`,
        detail: "编辑确认的校订文本",
        tone: "green",
        source: "final"
      })}
      ${sourceCard({
        kind: "speakers",
        iconName: "users",
        kicker: "SPEAKER TABLE",
        title: "说话人表",
        filename: sources.speakerFile,
        count: `${speakers.length} 位说话人`,
        detail: "姓名、角色与别名",
        tone: "blue",
        source: "speakers"
      })}
    </div>

    ${renderSourceCoverage(state)}
    ${renderRules()}

    <div class="local-callout">
      <span class="callout-icon">${icon("lock")}</span>
      <div>
        <strong>本地文件，本地解析</strong>
        <p>文件通过浏览器 File API 读取，不会发送到服务器。关闭浏览器前，当前项目会保存在 localStorage。</p>
      </div>
      <span class="coverage-big">${percent(sentences ? matched / sentences : 0)} <small>来源可追溯</small></span>
    </div>
  `;
}
