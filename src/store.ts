import { parseAsrTranscript, parseFinalTranscript, parseSpeakerTable } from "./align";
import { demoAsrText, demoFinalText, demoSepakers } from "./demo";
import {
  buildProject,
  pushRevision,
  snapshotProject,
  toggleParagraphProofread
} from "./project";
import type {
  ParagraphFilters,
  Project,
  SavedState,
  SourceBundle,
  ViewName
} from "./types";
import { clone, nowIso } from "./utils";

const STORAGE_KEY = "shengji.oral-history.workspace.v1";

export interface AppState {
  project: Project;
  view: ViewName;
  filters: ParagraphFilters;
  selectedParagraphId: string | null;
  splitModeId: string | null;
}

function stampDemoHistory(project: Project): void {
  const start = new Date("2026-11-30T09:12:00+08:00").getTime();
  [...project.revisions].reverse().forEach((revision, index) => {
    revision.timestamp = new Date(start + index * 13 * 60_000).toISOString();
  });
}

function seedDemoHistory(project: Project): void {
  const initialBefore = snapshotProject(project);
  pushRevision(
    project,
    initialBefore,
    "align",
    "完成三份素材对齐",
    `17 条自动分段 · 12 个校订段落 · ${project.speakers.length} 位说话人`,
    [],
    "三份独立素材",
    "12 个对齐段落"
  );

  [5, 6, 10, 11].forEach((index) => {
    const paragraph = project.paragraphs[index];
    if (paragraph) toggleParagraphProofread(project, paragraph.id);
  });

  const witness = project.paragraphs[4];
  const noteSpeaker = project.speakers.find((speaker) => speaker.role.includes("标注"));
  const originalSpeaker = project.speakers.find((speaker) => speaker.role.includes("同行"));
  if (witness && noteSpeaker && originalSpeaker) {
    const original = witness.speakerId;
    witness.speakerId = noteSpeaker.id;
    const before = snapshotProject(project);
    witness.speakerId = original;
    pushRevision(
      project,
      before,
      "rebind",
      "按录音复核说话人",
      "陈国安（同行者）确认由本人补充；校对状态保留",
      [witness.id],
      noteSpeaker.name,
      originalSpeaker.name
    );
  }

  const target = project.paragraphs[1];
  if (target) {
    const before = snapshotProject(project);
    const moved = target.sentences.splice(1);
    const next = {
      ...target,
      id: `para_demo_split`,
      sentences: moved,
      issue: null
    };
    project.paragraphs.splice(2, 0, next);
    pushRevision(
      project,
      before,
      "split",
      "拆分段落",
      "在「我提着蓝布包袱」前建立新段，句子仅移动、不复制",
      [target.id, next.id],
      "1 段 · 2 句",
      "2 段 · 1 + 1 句"
    );
    const mergeBefore = snapshotProject(project);
    target.sentences.push(...next.sentences);
    project.paragraphs.splice(2, 1);
    pushRevision(
      project,
      mergeBefore,
      "merge",
      "合并相邻段落",
      "核对后确认两句属于同一叙事单元，重新合并",
      [target.id],
      "2 段 · 1 + 1 句",
      "1 段 · 2 句"
    );
  }
  stampDemoHistory(project);
}

function createDemoProject(): Project {
  const sources: SourceBundle = {
    asrFile: "ASR_南港_林秀英_v03.txt",
    finalFile: "校订稿_林秀英_1130.docx.txt",
    speakerFile: "说话人表_南港项目.csv",
    asr: parseAsrTranscript(demoAsrText),
    final: parseFinalTranscript(demoFinalText),
    importedAt: "2026-11-30T08:42:00+08:00"
  };
  const project = buildProject("潮汐之间 · 林秀英口述", sources, clone(demoSepakers));
  seedDemoHistory(project);
  return project;
}

export function createInitialState(): AppState {
  return {
    project: createDemoProject(),
    view: "align",
    filters: { query: "", speakerId: "all", status: "all" },
    selectedParagraphId: null,
    splitModeId: null
  };
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const saved = JSON.parse(raw) as SavedState;
    if (!saved.project?.paragraphs?.length || !saved.project.speakers?.length) {
      return createInitialState();
    }
    return {
      project: saved.project,
      view: saved.view ?? "align",
      filters: { query: "", speakerId: "all", status: "all" },
      selectedParagraphId: saved.project.paragraphs[0]?.id ?? null,
      splitModeId: null
    };
  } catch {
    return createInitialState();
  }
}

export function saveState(state: AppState): string {
  const savedAt = nowIso();
  const payload: SavedState = {
    project: state.project,
    view: state.view,
    savedAt
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // The UI reports storage availability separately.
  }
  return savedAt;
}

export function resetWorkspace(): AppState {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore unavailable storage.
  }
  return createInitialState();
}

export function realignWithSources(
  state: AppState,
  asrText: string,
  finalText: string,
  speakerText: string,
  filenames: { asr: string; final: string; speakers: string }
): { matched: number; paragraphs: number; unmatched: number } {
  const asr = parseAsrTranscript(asrText);
  const final = parseFinalTranscript(finalText);
  const parsedSpeakers = speakerText.trim() ? parseSpeakerTable(speakerText) : state.project.speakers;
  if (!asr.length) throw new Error("自动转录中没有可识别的行");
  if (!final.length) throw new Error("最终校对版中没有可识别的段落");
  if (!parsedSpeakers.length) throw new Error("说话人表为空或格式无法识别");

  const before = snapshotProject(state.project);
  const sources: SourceBundle = {
    asrFile: filenames.asr || "粘贴的自动转录",
    finalFile: filenames.final || "粘贴的校订文本",
    speakerFile: filenames.speakers || "粘贴的说话人表",
    asr,
    final,
    importedAt: nowIso()
  };
  const rebuilt = buildProject(state.project.title, sources, parsedSpeakers);
  rebuilt.revisions = state.project.revisions;
  rebuilt.collection = state.project.collection;
  rebuilt.narrator =
    parsedSpeakers.find((speaker) => speaker.role.includes("讲述"))?.name ?? state.project.narrator;
  rebuilt.interviewer =
    parsedSpeakers.find((speaker) => speaker.role.includes("访谈"))?.name ?? state.project.interviewer;
  rebuilt.location = state.project.location;
  rebuilt.recordedOn = state.project.recordedOn;
  const matched = rebuilt.paragraphs.reduce(
    (total, paragraph) => total + paragraph.sentences.filter((sentence) => sentence.sourceSegmentIds.length).length,
    0
  );
  const unmatched = rebuilt.paragraphs.filter((paragraph) =>
    paragraph.issue?.includes("仅出现在自动转录中")
  ).length;
  pushRevision(
    rebuilt,
    before,
    "align",
    "重新合并三份素材",
    `${asr.length} 条自动分段 · ${final.length} 个校订段落 · ${parsedSpeakers.length} 位说话人`,
    [],
    `${state.project.paragraphs.length} 个旧段落`,
    `${rebuilt.paragraphs.length} 个新段落`
  );
  state.project = rebuilt;
  state.selectedParagraphId = rebuilt.paragraphs[0]?.id ?? null;
  state.splitModeId = null;
  return { matched, paragraphs: rebuilt.paragraphs.length, unmatched };
}

export function importProjectBackup(state: AppState, text: string): { paragraphs: number } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("JSON 文件无法解析");
  }
  const payload = parsed as { project?: Project } & Partial<Project>;
  const incoming = payload.project ?? (parsed as Project);
  if (
    !incoming ||
    !Array.isArray(incoming.paragraphs) ||
    !Array.isArray(incoming.speakers) ||
    !Array.isArray(incoming.revisions) ||
    !incoming.sources?.asr ||
    !incoming.sources?.final
  ) {
    throw new Error("不是有效的声迹项目备份");
  }
  const before = snapshotProject(state.project);
  const restored: Project = {
    ...clone(incoming),
    id: incoming.id || `project_${Date.now().toString(36)}`,
    updatedAt: nowIso()
  };
  pushRevision(
    restored,
    before,
    "restore",
    "导入项目备份",
    `从本地 JSON 恢复 ${restored.paragraphs.length} 个段落与 ${restored.revisions.length} 条历史记录`,
    [],
    `${state.project.paragraphs.length} 段`,
    `${restored.paragraphs.length} 段`
  );
  state.project = restored;
  state.selectedParagraphId = restored.paragraphs[0]?.id ?? null;
  state.splitModeId = null;
  return { paragraphs: restored.paragraphs.length };
}

export function storageAvailable(): boolean {
  try {
    const key = "__shengji_test__";
    localStorage.setItem(key, "1");
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
