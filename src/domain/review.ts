import type {
  AnchorStatus,
  DecisionRecord,
  ExportGroupSummary,
  ExportReport,
  GroupMember,
  MergeInput,
  OpinionGroup,
  ReviewAnnotation,
  ReviewDocument,
  SplitInput,
  WorkspaceState,
} from "../types";

const CURRENT_USER = "陈默";

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function normalizeOrders(groups: OpinionGroup[]): OpinionGroup[] {
  return [...groups]
    .sort((a, b) => a.order - b.order)
    .map((group, index) => ({ ...group, order: index + 1 }));
}

export function unique<T>(items: T[]): T[] {
  return [...new Set(items)];
}

export function createId(prefix: string): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${random}`;
}

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\s，。、“”‘’；：！？,.!?;:'"()[\]（）《》【】—-]/g, "");
}

function bigramCounts(text: string): Map<string, number> {
  const normalized = normalizeText(text);
  const counts = new Map<string, number>();
  if (normalized.length < 2) {
    if (normalized) counts.set(normalized, 1);
    return counts;
  }
  for (let index = 0; index < normalized.length - 1; index += 1) {
    const pair = normalized.slice(index, index + 2);
    counts.set(pair, (counts.get(pair) ?? 0) + 1);
  }
  return counts;
}

export function diceSimilarity(left: string, right: string): number {
  const leftCounts = bigramCounts(left);
  const rightCounts = bigramCounts(right);
  let leftTotal = 0;
  let rightTotal = 0;
  let intersection = 0;
  for (const count of leftCounts.values()) leftTotal += count;
  for (const count of rightCounts.values()) rightTotal += count;
  if (!leftTotal && !rightTotal) return 1;
  if (!leftTotal || !rightTotal) return 0;
  for (const [pair, count] of leftCounts) {
    intersection += Math.min(count, rightCounts.get(pair) ?? 0);
  }
  return (2 * intersection) / (leftTotal + rightTotal);
}

function exactOccurrence(
  text: string,
  quote: string,
  preferredStart: number,
): number {
  if (!quote) return -1;
  const positions: number[] = [];
  let cursor = text.indexOf(quote);
  while (cursor >= 0) {
    positions.push(cursor);
    cursor = text.indexOf(quote, cursor + Math.max(1, quote.length));
  }
  if (!positions.length) return -1;
  return positions.reduce((best, current) =>
    Math.abs(current - preferredStart) < Math.abs(best - preferredStart)
      ? current
      : best,
  );
}

export interface QuoteLocation {
  start: number;
  end: number;
  text: string;
  mode: "exact" | "fuzzy" | "missing";
  similarity: number;
}

export function locateQuote(
  sourceText: string,
  quote: string,
  preferredStart = 0,
): QuoteLocation {
  const exactStart = exactOccurrence(sourceText, quote, preferredStart);
  if (exactStart >= 0) {
    return {
      start: exactStart,
      end: exactStart + quote.length,
      text: quote,
      mode: "exact",
      similarity: 1,
    };
  }

  if (!sourceText || !quote) {
    return { start: -1, end: -1, text: "", mode: "missing", similarity: 0 };
  }

  const quoteLength = quote.length;
  const minLength = Math.max(2, Math.floor(quoteLength * 0.62));
  const maxLength = Math.min(
    sourceText.length,
    Math.ceil(quoteLength * 1.38),
  );
  const lengthStep = Math.max(1, Math.floor(quoteLength * 0.08));
  let best: QuoteLocation = {
    start: -1,
    end: -1,
    text: "",
    mode: "missing",
    similarity: 0,
  };

  for (let length = minLength; length <= maxLength; length += lengthStep) {
    const lastStart = sourceText.length - length;
    for (let start = 0; start <= lastStart; start += 1) {
      const candidate = sourceText.slice(start, start + length);
      const score = diceSimilarity(candidate, quote);
      if (score > best.similarity) {
        best = {
          start,
          end: start + length,
          text: candidate,
          mode: "fuzzy",
          similarity: score,
        };
      }
    }
  }

  if (best.similarity >= 0.57) return best;

  const preferredLength = Math.min(quote.length, sourceText.length);
  const preferredCandidate = sourceText.slice(
    Math.max(0, preferredStart),
    Math.max(0, preferredStart) + preferredLength,
  );
  const preferredScore = diceSimilarity(preferredCandidate, quote);
  if (preferredScore >= 0.57) {
    return {
      start: Math.max(0, preferredStart),
      end: Math.max(0, preferredStart) + preferredCandidate.length,
      text: preferredCandidate,
      mode: "fuzzy",
      similarity: preferredScore,
    };
  }

  return { start: -1, end: -1, text: "", mode: "missing", similarity: 0 };
}

function sectionTitle(
  document: ReviewDocument,
  sectionId: string,
): string {
  return (
    document.sections.find((section) => section.id === sectionId)?.title ??
    "未知章节"
  );
}

export function resolveAnnotation(
  annotation: ReviewAnnotation,
  document: ReviewDocument,
  at = nowIso(),
): ReviewAnnotation {
  const paragraph =
    document.paragraphs.find(
      (item) => item.id === annotation.anchor.paragraphId,
    ) ?? document.paragraphs.find((item) => item.id === annotation.paragraphId);

  if (!paragraph) {
    return {
      ...annotation,
      anchorStatus: "invalid",
      anchorNote: "原段落已从文档中移除；原始引用与批注已完整保留。",
      anchor: {
        ...annotation.anchor,
        resolvedText: "",
        lastResolvedAt: at,
      },
    };
  }

  const location = locateQuote(
    paragraph.text,
    annotation.anchor.quote,
    annotation.anchor.start,
  );
  if (location.mode === "missing") {
    return {
      ...annotation,
      anchorStatus: "invalid",
      anchorNote: "引用文本已从当前段落中移除；原始锚点已保留，需人工复核。",
      anchor: {
        ...annotation.anchor,
        paragraphId: paragraph.id,
        resolvedText: "",
        lastResolvedAt: at,
      },
    };
  }

  const movedSection =
    paragraph.sectionId !== annotation.anchor.sectionIdAtCreation;
  const movedOrder = paragraph.order !== annotation.anchor.orderAtCreation;
  const movedOffset =
    location.mode === "exact" && location.start !== annotation.anchor.start;
  const wasRelocated =
    movedSection || movedOrder || movedOffset || location.mode === "fuzzy";

  let note = "";
  if (movedSection) {
    note = `段落已移至「${sectionTitle(document, paragraph.sectionId)}」，批注按稳定段落 ID 重新定位。`;
  } else if (movedOrder) {
    note = "段落顺序已调整，批注已随原文重新定位。";
  } else if (movedOffset) {
    note = "段落文字编辑导致位置变化，批注已按原引用重新定位。";
  } else if (location.mode === "fuzzy") {
    note = `引用有轻微改动，已按上下文模糊重定位（相似度 ${Math.round(location.similarity * 100)}%）。`;
  }

  return {
    ...annotation,
    paragraphId: paragraph.id,
    anchorStatus: wasRelocated ? "relocated" : "active",
    anchorNote: note,
    anchor: {
      ...annotation.anchor,
      paragraphId: paragraph.id,
      start: location.start,
      end: location.end,
      resolvedText: location.text,
      lastResolvedAt: at,
    },
  };
}

export function resolveAllAnchors(
  state: WorkspaceState,
  at = nowIso(),
): WorkspaceState {
  const annotations = state.annotations.map((annotation) =>
    resolveAnnotation(annotation, state.document, at),
  );
  return syncMemberStates({
    ...state,
    annotations,
    document: { ...state.document, updatedAt: at },
    updatedAt: at,
  });
}

export function syncMemberStates(state: WorkspaceState): WorkspaceState {
  const annotations = new Map(
    state.annotations.map((annotation) => [annotation.id, annotation]),
  );
  return {
    ...state,
    groups: state.groups.map((group) => ({
      ...group,
      members: group.members.map((member) => {
        const annotation = annotations.get(member.annotationId);
        if (!annotation) return member;
        return {
          ...member,
          anchorStatus: annotation.anchorStatus,
          anchorNote: annotation.anchorNote,
        };
      }),
    })),
  };
}

export function memberFromAnnotation(
  annotation: ReviewAnnotation,
  reviewer: { name: string; initials: string; color: string },
  sourceGroupId: string,
  sourceGroupTitle: string,
  at: string,
): GroupMember {
  return {
    annotationId: annotation.id,
    sourceGroupId,
    sourceGroupTitle,
    reviewerId: annotation.reviewerId,
    reviewerName: reviewer.name,
    reviewerInitials: reviewer.initials,
    reviewerColor: reviewer.color,
    quote: annotation.quote,
    comment: annotation.comment,
    tags: [...annotation.tags],
    anchorStatus: annotation.anchorStatus,
    anchorNote: annotation.anchorNote,
    addedAt: at,
  };
}

function decision(
  type: DecisionRecord["type"],
  title: string,
  groupIds: string[],
  memberIds: string[],
  detail: string,
  at: string,
): DecisionRecord {
  return {
    id: createId("decision"),
    type,
    title,
    at,
    groupIds,
    memberIds: unique(memberIds),
    detail,
  };
}

function replaceGroups(groups: OpinionGroup[], at: string): OpinionGroup[] {
  return normalizeOrders(groups).map((group) => ({ ...group, updatedAt: at }));
}

export function mergeOpinionGroups(
  state: WorkspaceState,
  input: MergeInput,
  at = nowIso(),
): WorkspaceState {
  const selected = state.groups
    .filter((group) => input.groupIds.includes(group.id))
    .sort((a, b) => a.order - b.order);
  if (selected.length < 2) {
    throw new Error("至少选择两个意见组才能合并");
  }

  const selectedIds = new Set(selected.map((group) => group.id));
  const nextNumber = state.nextGroupNumber;
  const groupId = `group-${String(nextNumber).padStart(2, "0")}`;
  const insertOrder =
    selected.reduce((lowest, group) => Math.min(lowest, group.order), 99) -
    0.25;
  const members = selected.flatMap((group) =>
    group.members.map((member) => ({
      ...member,
      sourceGroupId: group.id,
      sourceGroupTitle: group.title,
    })),
  );
  const tags = unique([
    ...input.tags,
    ...selected.flatMap((group) => group.tags),
  ]);
  const newGroup: OpinionGroup = {
    id: groupId,
    title: input.title.trim() || `合并意见 · ${selected.length} 个来源`,
    summary: input.summary.trim(),
    tags,
    order: insertOrder,
    members,
    createdAt: at,
    updatedAt: at,
    mergeInfo: {
      sourceGroupIds: selected.map((group) => group.id),
      sourceGroupTitles: selected.map((group) => group.title),
      mergedAt: at,
      mergedBy: CURRENT_USER,
    },
  };
  const archive = [
    ...state.archive,
    ...selected.map((group) => ({
      id: createId("archive"),
      action: "merge" as const,
      at,
      resultingGroupIds: [groupId],
      snapshot: clone(group),
    })),
  ];
  const record = decision(
    "merge",
    `合并 ${selected.length} 个意见组`,
    [groupId, ...selected.map((group) => group.id)],
    members.map((member) => member.annotationId),
    `来源：${selected.map((group) => group.title).join("；")}`,
    at,
  );

  return {
    ...state,
    groups: replaceGroups(
      [...state.groups.filter((group) => !selectedIds.has(group.id)), newGroup],
      at,
    ),
    archive,
    decisions: [record, ...state.decisions],
    nextGroupNumber: nextNumber + 1,
    updatedAt: at,
  };
}

export function splitOpinionGroup(
  state: WorkspaceState,
  input: SplitInput,
  at = nowIso(),
): WorkspaceState {
  const group = state.groups.find((item) => item.id === input.groupId);
  if (!group) throw new Error("意见组不存在");
  const selectedIds = new Set(input.memberIds);
  const splitMembers = group.members.filter((member) =>
    selectedIds.has(member.annotationId),
  );
  const remainingMembers = group.members.filter(
    (member) => !selectedIds.has(member.annotationId),
  );
  if (!splitMembers.length) throw new Error("请选择要拆出的意见");
  if (!remainingMembers.length) {
    throw new Error("拆分后原组不能为空，请至少保留一条意见");
  }

  const nextNumber = state.nextGroupNumber;
  const newGroupId = `group-${String(nextNumber).padStart(2, "0")}`;
  const updatedOriginal: OpinionGroup = {
    ...group,
    members: remainingMembers,
    updatedAt: at,
  };
  const newGroup: OpinionGroup = {
    id: newGroupId,
    title: input.title.trim() || `${group.title} · 拆分项`,
    summary: input.summary.trim(),
    tags: unique(splitMembers.flatMap((member) => member.tags)),
    order: group.order + 0.25,
    members: splitMembers.map((member) => ({
      ...member,
      sourceGroupId: group.id,
      sourceGroupTitle: group.title,
    })),
    createdAt: at,
    updatedAt: at,
  };
  const archive = [
    ...state.archive,
    {
      id: createId("archive"),
      action: "split" as const,
      at,
      resultingGroupIds: [group.id, newGroupId],
      snapshot: clone(group),
    },
  ];
  const record = decision(
    "split",
    `拆分「${group.title}」`,
    [group.id, newGroupId],
    group.members.map((member) => member.annotationId),
    `原组保留 ${remainingMembers.length} 条，新组接收 ${splitMembers.length} 条；成员总数保持不变。`,
    at,
  );
  const groups = state.groups.map((item) =>
    item.id === group.id ? updatedOriginal : item,
  );
  groups.push(newGroup);

  return {
    ...state,
    groups: replaceGroups(groups, at),
    archive,
    decisions: [record, ...state.decisions],
    nextGroupNumber: nextNumber + 1,
    updatedAt: at,
  };
}

export function moveGroup(
  state: WorkspaceState,
  groupId: string,
  direction: -1 | 1,
  at = nowIso(),
): WorkspaceState {
  const ordered = [...state.groups].sort((a, b) => a.order - b.order);
  const currentIndex = ordered.findIndex((group) => group.id === groupId);
  const targetIndex = currentIndex + direction;
  if (currentIndex < 0 || targetIndex < 0 || targetIndex >= ordered.length) {
    return state;
  }
  const [moved] = ordered.splice(currentIndex, 1);
  ordered.splice(targetIndex, 0, moved);
  const groups = normalizeOrders(
    ordered.map((group, index) => ({ ...group, order: index + 1 })),
  );
  const record = decision(
    "reorder",
    `调整「${moved.title}」顺序`,
    [moved.id],
    moved.members.map((member) => member.annotationId),
    `位置从第 ${currentIndex + 1} 组移动到第 ${targetIndex + 1} 组。`,
    at,
  );
  return {
    ...state,
    groups,
    decisions: [record, ...state.decisions],
    updatedAt: at,
  };
}

export function recordAnchorResolution(
  state: WorkspaceState,
  before: ReviewAnnotation[],
  at = nowIso(),
): WorkspaceState {
  const beforeMap = new Map(before.map((item) => [item.id, item]));
  const changed = state.annotations.filter((annotation) => {
    const previous = beforeMap.get(annotation.id);
    return (
      previous &&
      (previous.anchorStatus !== annotation.anchorStatus ||
        previous.anchorNote !== annotation.anchorNote)
    );
  });
  if (!changed.length) return state;
  const invalid = changed.filter(
    (annotation) => annotation.anchorStatus === "invalid",
  ).length;
  const relocated = changed.filter(
    (annotation) => annotation.anchorStatus === "relocated",
  ).length;
  const record = decision(
    invalid ? "invalidate" : "relocate",
    "重新解析批注锚点",
    [],
    changed.map((annotation) => annotation.id),
    `重新定位 ${relocated} 条，明确失效 ${invalid} 条。`,
    at,
  );
  return {
    ...state,
    decisions: [record, ...state.decisions],
    updatedAt: at,
  };
}

export function overlapMap(
  annotations: ReviewAnnotation[],
): Map<string, string[]> {
  const result = new Map<string, string[]>();
  const located = annotations.filter(
    (annotation) =>
      annotation.anchorStatus !== "invalid" &&
      annotation.anchor.resolvedText.length > 0,
  );
  for (const annotation of located) {
    const overlaps = located
      .filter(
        (other) =>
          other.id !== annotation.id &&
          other.paragraphId === annotation.paragraphId &&
          other.anchor.start < annotation.anchor.end &&
          other.anchor.end > annotation.anchor.start,
      )
      .map((other) => other.id);
    result.set(annotation.id, overlaps);
  }
  return result;
}

export function stateGroupStatus(group: OpinionGroup): {
  invalid: number;
  relocated: number;
  merged: boolean;
} {
  return {
    invalid: group.members.filter((member) => member.anchorStatus === "invalid")
      .length,
    relocated: group.members.filter(
      (member) => member.anchorStatus === "relocated",
    ).length,
    merged: group.members.length > 1,
  };
}

export function isUnmerged(group: OpinionGroup): boolean {
  return group.members.length === 1;
}

function memberStates(group: OpinionGroup): Record<AnchorStatus, number> {
  return group.members.reduce<Record<AnchorStatus, number>>(
    (counts, member) => {
      counts[member.anchorStatus] += 1;
      return counts;
    },
    { active: 0, relocated: 0, invalid: 0 },
  );
}

function groupSummary(group: OpinionGroup): ExportGroupSummary {
  return {
    id: group.id,
    order: group.order,
    title: group.title,
    summary: group.summary,
    tags: [...group.tags],
    memberCount: group.members.length,
    sourceGroupTitles: unique(
      group.members.map((member) => member.sourceGroupTitle),
    ),
    memberStates: memberStates(group),
  };
}

export function buildExportReport(
  state: WorkspaceState,
  at = nowIso(),
): ExportReport {
  const mergedGroups = state.groups.filter((group) => group.members.length > 1);
  const unmergedGroups = state.groups.filter(isUnmerged);
  const activeMemberIds = state.groups.flatMap((group) =>
    group.members.map((member) => member.annotationId),
  );
  const sourceIds = new Set(state.annotations.map((annotation) => annotation.id));
  const uniqueActive = new Set(activeMemberIds);
  const inconsistent = state.annotations.map((annotation) => ({
    annotation,
    reviewerName:
      state.reviewers.find((reviewer) => reviewer.id === annotation.reviewerId)
        ?.name ?? "未知审稿人",
  }));

  return {
    exportedAt: at,
    document: {
      title: state.document.title,
      version: state.document.version,
      updatedAt: state.document.updatedAt,
      paragraphCount: state.document.paragraphs.length,
    },
    totals: {
      sourceAnnotations: state.annotations.length,
      activeGroups: state.groups.length,
      unmergedGroups: unmergedGroups.length,
      mergedGroups: mergedGroups.length,
      invalidAnchors: state.annotations.filter(
        (annotation) => annotation.anchorStatus === "invalid",
      ).length,
      relocatedAnchors: state.annotations.filter(
        (annotation) => annotation.anchorStatus === "relocated",
      ).length,
    },
    unmergedGroups: unmergedGroups.map(groupSummary),
    groups: [...state.groups]
      .sort((a, b) => a.order - b.order)
      .map((group) => ({
        ...groupSummary(group),
        members: group.members.map((member) => ({ ...member })),
      })),
    anchorExceptions: inconsistent
      .filter(({ annotation }) => annotation.anchorStatus !== "active")
      .map(({ annotation, reviewerName }) => ({
        annotationId: annotation.id,
        reviewerName,
        quote: annotation.quote,
        status: annotation.anchorStatus,
        note: annotation.anchorNote,
      })),
    decisions: state.decisions.map((item) => ({ ...item })),
    validation: {
      unmergedCountMatches:
        unmergedGroups.length === state.groups.filter(isUnmerged).length,
      memberConservation:
        uniqueActive.size === sourceIds.size && activeMemberIds.length === sourceIds.size,
      activeMemberCount: activeMemberIds.length,
      annotatedSourceCount: sourceIds.size,
    },
  };
}

export function reportToMarkdown(report: ExportReport): string {
  const unmergedItems = report.unmergedGroups.length
    ? report.unmergedGroups
        .map(
          (group, index) =>
            `${index + 1}. ${group.title}（${group.memberCount} 条来源，${group.memberStates.invalid} 条失效）`,
        )
        .join("\n")
    : "无";
  const groupItems = report.groups
    .map(
      (group) =>
        `### ${group.order}. ${group.title}\n` +
        `${group.summary}\n` +
        `标签：${group.tags.join("、") || "无"} · 来源 ${group.memberCount} 条 · 失效 ${group.memberStates.invalid} 条\n` +
        group.members
          .map(
            (member) =>
              `- ${member.reviewerName}：「${member.quote}」\n  ${member.comment}\n  状态：${statusLabel(member.anchorStatus)}${member.anchorNote ? `（${member.anchorNote}）` : ""}`,
          )
          .join("\n"),
    )
    .join("\n\n");
  const exceptions = report.anchorExceptions.length
    ? report.anchorExceptions
        .map(
          (item) =>
            `- ${item.reviewerName}「${item.quote}」：${statusLabel(item.status)} — ${item.note}`,
        )
        .join("\n")
    : "无";

  return [
    `# ${report.document.title} · 审稿意见汇总`,
    `版本 ${report.document.version} · 导出于 ${formatDateTime(report.exportedAt)}`,
    "",
    "## 汇总",
    `- 审稿来源：${report.totals.sourceAnnotations} 条`,
    `- 意见组：${report.totals.activeGroups} 组（已合并 ${report.totals.mergedGroups} 组）`,
    `- 剩余未合并意见：${report.totals.unmergedGroups} 组`,
    `- 重定位锚点：${report.totals.relocatedAnchors} 条`,
    `- 明确失效锚点：${report.totals.invalidAnchors} 条`,
    `- 成员守恒校验：${report.validation.memberConservation ? "通过" : "未通过"}`,
    "",
    `## 剩余未合并意见（${report.unmergedGroups.length} 组）`,
    unmergedItems,
    "",
    "## 意见组明细",
    groupItems,
    "",
    "## 锚点例外",
    exceptions,
    "",
  ].join("\n");
}

export function statusLabel(status: AnchorStatus): string {
  if (status === "active") return "可定位";
  if (status === "relocated") return "已重定位";
  return "已失效";
}

export function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

export function formatLongDate(value: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(value));
}
