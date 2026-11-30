import { paragraphProofread } from "./project";
import type { Project } from "./types";

function speakerName(project: Project, speakerId: string): string {
  return project.speakers.find((speaker) => speaker.id === speakerId)?.name ?? "未绑定";
}

function paragraphText(project: Project, index: number): string {
  return project.paragraphs[index].sentences.map((sentence) => sentence.text).join("");
}

export function projectToMarkdown(project: Project): string {
  const reviewed = project.paragraphs.filter(paragraphProofread).length;
  const lines = [
    `# ${project.title}`,
    "",
    `- 项目：${project.collection}`,
    `- 讲述者：${project.narrator}`,
    `- 访谈者：${project.interviewer}`,
    `- 录音日期：${project.recordedOn}`,
    `- 地点：${project.location}`,
    `- 对齐段落：${project.paragraphs.length}`,
    `- 校对完成：${reviewed}/${project.paragraphs.length}`,
    `- 导出时间：${new Date().toLocaleString("zh-CN", { hour12: false })}`,
    "",
    "---",
    ""
  ];
  project.paragraphs.forEach((paragraph, index) => {
    const speaker = speakerName(project, paragraph.speakerId);
    const status = paragraphProofread(paragraph) ? "已校对" : "待校对";
    lines.push(
      `### ${String(index + 1).padStart(2, "0")} · ${speaker}${paragraph.startTime ? ` · ${paragraph.startTime}` : ""}`,
      "",
      paragraphText(project, index),
      "",
      `> ${status} · 对齐度 ${Math.round(paragraph.confidence * 100)}% · ${paragraph.sentences.length} 句`,
      ""
    );
  });
  lines.push("---", "", "由「声迹 · 口述史段落对齐台」在浏览器本地导出。");
  return lines.join("\n");
}

export function projectToPlainText(project: Project): string {
  const lines = [
    project.title,
    `${project.collection} · ${project.recordedOn}`,
    "=".repeat(36),
    ""
  ];
  project.paragraphs.forEach((paragraph, index) => {
    lines.push(
      `[${String(index + 1).padStart(2, "0")}] ${speakerName(project, paragraph.speakerId)}${paragraph.startTime ? ` (${paragraph.startTime})` : ""}${paragraphProofread(paragraph) ? "" : " [待校对]"}`,
      paragraphText(project, index),
      ""
    );
  });
  return lines.join("\n");
}

export function projectToJson(project: Project): string {
  return JSON.stringify(
    {
      format: "shengji-oral-history-project",
      version: 1,
      exportedAt: new Date().toISOString(),
      project
    },
    null,
    2
  );
}

export function revisionsToMarkdown(project: Project): string {
  const lines = [
    `# ${project.title} · 修订日志`,
    "",
    `导出时间：${new Date().toLocaleString("zh-CN", { hour12: false })}`,
    `记录数量：${project.revisions.length}`,
    "",
    "---",
    ""
  ];
  project.revisions.forEach((revision, index) => {
    lines.push(
      `## ${project.revisions.length - index}. ${revision.title}`,
      "",
      `- 时间：${new Date(revision.timestamp).toLocaleString("zh-CN", { hour12: false })}`,
      `- 类型：${revision.kind}`,
      `- 变化：${revision.before} → ${revision.after}`,
      `- 详情：${revision.detail}`,
      ""
    );
  });
  return lines.join("\n");
}

export function asrSourceText(project: Project): string {
  return project.sources.asr
    .map((segment) => `[${segment.time || "--:--"}] ${segment.speakerName}：${segment.text}`)
    .join("\n");
}

export function finalSourceText(project: Project): string {
  return project.sources.final
    .map((paragraph) => `${paragraph.speakerName}：${paragraph.text}`)
    .join("\n");
}

export function speakerSourceText(project: Project): string {
  return [
    "姓名,角色,别名,颜色",
    ...project.speakers.map((speaker) =>
      [speaker.name, speaker.role, speaker.note, speaker.color]
        .map((cell) => `"${cell.replaceAll('"', '""')}"`)
        .join(",")
    )
  ].join("\n");
}
