import { alignSources, findDuplicateSentenceIds } from "./align";
import type {
  Paragraph,
  Project,
  ProjectSnapshot,
  Revision,
  RevisionKind,
  Speaker
} from "./types";
import { clone, nowIso, uid } from "./utils";

export function snapshotProject(project: Project): ProjectSnapshot {
  return {
    title: project.title,
    paragraphs: clone(project.paragraphs),
    speakers: clone(project.speakers),
    sources: clone(project.sources)
  };
}

export function paragraphProofread(paragraph: Paragraph): boolean {
  return paragraph.sentences.length > 0 && paragraph.sentences.every((sentence) => sentence.proofread);
}

export function paragraphReviewedCount(paragraph: Paragraph): number {
  return paragraph.sentences.filter((sentence) => sentence.proofread).length;
}

export function allSentenceCount(project: Project): number {
  return project.paragraphs.reduce((total, paragraph) => total + paragraph.sentences.length, 0);
}

export function reviewedSentenceCount(project: Project): number {
  return project.paragraphs.reduce((total, paragraph) => total + paragraphReviewedCount(paragraph), 0);
}

export function projectProgress(project: Project): number {
  const total = allSentenceCount(project);
  return total ? Math.round((reviewedSentenceCount(project) / total) * 100) : 0;
}

export function projectStats(project: Project) {
  return {
    paragraphs: project.paragraphs.length,
    review: project.paragraphs.filter((paragraph) => !paragraphProofread(paragraph)).length,
    proofread: project.paragraphs.filter((paragraph) => paragraphProofread(paragraph)).length,
    progress: projectProgress(project),
    revisions: project.revisions.length,
    sentences: allSentenceCount(project)
  };
}

export function makeRevision(
  before: ProjectSnapshot,
  kind: RevisionKind,
  title: string,
  detail: string,
  paragraphIds: string[],
  beforeLabel: string,
  afterLabel: string
): Revision {
  return {
    id: uid("rev"),
    kind,
    timestamp: nowIso(),
    title,
    detail,
    paragraphIds,
    before: beforeLabel,
    after: afterLabel,
    snapshot: before
  };
}

export function pushRevision(
  project: Project,
  before: ProjectSnapshot,
  kind: RevisionKind,
  title: string,
  detail: string,
  paragraphIds: string[],
  beforeLabel: string,
  afterLabel: string
): void {
  project.revisions.unshift(
    makeRevision(before, kind, title, detail, paragraphIds, beforeLabel, afterLabel)
  );
  project.updatedAt = nowIso();
}

export function splitParagraph(
  project: Project,
  paragraphId: string,
  boundary: number
): Paragraph | null {
  const index = project.paragraphs.findIndex((paragraph) => paragraph.id === paragraphId);
  if (index < 0) return null;
  const paragraph = project.paragraphs[index];
  if (boundary <= 0 || boundary >= paragraph.sentences.length) return null;

  const before = snapshotProject(project);
  const movedSentences = paragraph.sentences.splice(boundary);
  const next: Paragraph = {
    ...paragraph,
    id: uid("para"),
    sentences: movedSentences,
    issue: null
  };
  project.paragraphs.splice(index + 1, 0, next);
  pushRevision(
    project,
    before,
    "split",
    "拆分段落",
    `在「${movedSentences[0].text.slice(0, 22)}…」前建立新段，句子仅移动、不复制`,
    [paragraph.id, next.id],
    `1 段 · ${paragraph.sentences.length + movedSentences.length} 句`,
    `2 段 · ${paragraph.sentences.length} + ${movedSentences.length} 句`
  );
  return next;
}

export function mergeParagraphWithNext(project: Project, paragraphId: string): Paragraph | null {
  const index = project.paragraphs.findIndex((paragraph) => paragraph.id === paragraphId);
  if (index < 0 || index >= project.paragraphs.length - 1) return null;
  const current = project.paragraphs[index];
  const next = project.paragraphs[index + 1];
  if (current.speakerId !== next.speakerId) return null;
  const before = snapshotProject(project);
  current.sentences.push(...next.sentences);
  project.paragraphs.splice(index + 1, 1);
  pushRevision(
    project,
    before,
    "merge",
    "合并相邻段落",
    `将「${next.sentences[0].text.slice(0, 22)}…」起的内容并入前段`,
    [current.id, next.id],
    `2 段 · ${current.sentences.length - next.sentences.length} + ${next.sentences.length} 句`,
    `1 段 · ${current.sentences.length} 句`
  );
  return current;
}

export function rebindSpeaker(
  project: Project,
  paragraphId: string,
  speakerId: string
): boolean {
  const paragraph = project.paragraphs.find((item) => item.id === paragraphId);
  const previous = paragraph ? project.speakers.find((speaker) => speaker.id === paragraph.speakerId) : null;
  const next = project.speakers.find((speaker) => speaker.id === speakerId);
  if (!paragraph || !next || paragraph.speakerId === speakerId) return false;
  const before = snapshotProject(project);
  const proofreadBefore = paragraph.sentences.filter((sentence) => sentence.proofread).length;
  paragraph.speakerId = speakerId;
  pushRevision(
    project,
    before,
    "rebind",
    "重新绑定说话人",
    `「${paragraph.sentences[0]?.text.slice(0, 24) ?? "空段落"}…」由 ${previous?.name ?? "未绑定"} 改为 ${next.name}；校对状态保持不变`,
    [paragraph.id],
    previous?.name ?? "未绑定",
    `${next.name} · 保留 ${proofreadBefore}/${paragraph.sentences.length} 句校对状态`
  );
  return true;
}

export function toggleParagraphProofread(project: Project, paragraphId: string): boolean {
  const paragraph = project.paragraphs.find((item) => item.id === paragraphId);
  if (!paragraph) return false;
  const before = snapshotProject(project);
  const wasProofread = paragraphProofread(paragraph);
  paragraph.sentences.forEach((sentence) => {
    sentence.proofread = !wasProofread;
  });
  pushRevision(
    project,
    before,
    "proofread",
    wasProofread ? "撤回校对标记" : "标记段落已校对",
    `${paragraph.sentences.length} 个句子 · ${paragraph.sentences[0]?.text.slice(0, 32) ?? ""}…`,
    [paragraph.id],
    wasProofread ? "已校对" : "待校对",
    wasProofread ? "待校对" : "已校对"
  );
  return true;
}

export function updateSentenceText(
  project: Project,
  paragraphId: string,
  sentenceId: string,
  text: string
): boolean {
  const paragraph = project.paragraphs.find((item) => item.id === paragraphId);
  const sentence = paragraph?.sentences.find((item) => item.id === sentenceId);
  const nextText = text.trim();
  if (!sentence || !nextText || nextText === sentence.text) return false;
  const before = snapshotProject(project);
  sentence.text = nextText;
  sentence.proofread = false;
  pushRevision(
    project,
    before,
    "edit",
    "修订句内文本",
    `人工改写「${nextText.slice(0, 36)}…」，该句转为待校对`,
    [paragraphId],
    "原文",
    "人工修订"
  );
  return true;
}

export function addSpeaker(project: Project, speaker: Omit<Speaker, "id">): Speaker {
  const before = snapshotProject(project);
  const created: Speaker = { ...speaker, id: uid("speaker") };
  project.speakers.push(created);
  pushRevision(
    project,
    before,
    "speaker",
    "新增说话人",
    `${created.name} · ${created.role}`,
    [],
    "说话人表",
    `新增 ${created.name}`
  );
  return created;
}

export function restoreRevision(project: Project, revisionId: string): boolean {
  const revision = project.revisions.find((item) => item.id === revisionId);
  if (!revision) return false;
  const before = snapshotProject(project);
  const previousCount = project.paragraphs.length;
  const restoredCount = revision.snapshot.paragraphs.length;
  project.title = revision.snapshot.title;
  project.paragraphs = clone(revision.snapshot.paragraphs);
  project.speakers = clone(revision.snapshot.speakers);
  project.sources = clone(revision.snapshot.sources);
  pushRevision(
    project,
    before,
    "restore",
    "恢复到历史版本",
    `已恢复「${revision.title}」之前的 ${restoredCount} 个段落；恢复动作本身已留痕`,
    [],
    `${previousCount} 段`,
    `${restoredCount} 段`
  );
  return true;
}

export function validateParagraphs(paragraphs: Paragraph[]): void {
  const duplicates = findDuplicateSentenceIds(paragraphs);
  if (duplicates.length) {
    throw new Error(`检测到重复句子引用：${duplicates.join(", ")}`);
  }
}

export function buildProject(
  title: string,
  sources: Project["sources"],
  speakers: Speaker[]
): Project {
  const aligned = alignSources(sources.asr, sources.final, speakers);
  return {
    id: uid("project"),
    title,
    collection: "南港码头记忆计划",
    narrator: speakers.find((speaker) => speaker.role.includes("讲述"))?.name ?? "未命名讲述者",
    interviewer: speakers.find((speaker) => speaker.role.includes("访谈"))?.name ?? "未命名访谈者",
    location: "南港 · 三号仓库旧址",
    recordedOn: "2026-11-18",
    speakers,
    paragraphs: aligned.paragraphs,
    revisions: [],
    sources,
    updatedAt: nowIso()
  };
}
