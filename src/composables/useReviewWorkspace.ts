import { computed, onBeforeUnmount, reactive, ref, watch } from "vue";
import {
  createId,
  buildExportReport,
  createSeedState,
  formatDateTime,
  mergeOpinionGroups,
  moveGroup as moveGroupInState,
  recordAnchorResolution,
  reportToMarkdown,
  resolveAllAnchors,
  splitOpinionGroup,
  syncMemberStates,
} from "../domain";
import type {
  AnchorStatus,
  GroupMember,
  ImportPayload,
  MergeInput,
  OpinionGroup,
  ReviewAnnotation,
  ReviewDocument,
  SplitInput,
  UndoEntry,
  WorkspaceState,
} from "../types";

const STORAGE_KEY = "review-synthesis-workspace:v1";
const MAX_HISTORY = 30;

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function loadState(): WorkspaceState {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return createSeedState();
    const parsed = JSON.parse(stored) as WorkspaceState;
    if (
      parsed.schemaVersion === 1 &&
      parsed.document &&
      Array.isArray(parsed.annotations) &&
      Array.isArray(parsed.groups) &&
      Array.isArray(parsed.reviewers)
    ) {
      return syncMemberStates(parsed);
    }
  } catch {
    localStorage.removeItem(STORAGE_KEY);
  }
  return createSeedState();
}

export interface ImportResult {
  annotations: number;
  reviewers: number;
  invalidAnchors: number;
}

export function useReviewWorkspace() {
  const state = reactive<WorkspaceState>(loadState());
  const undoStack = ref<UndoEntry[]>([]);
  const redoStack = ref<UndoEntry[]>([]);
  const selectedGroupIds = ref<string[]>([]);
  const activeGroupId = ref<string | null>(state.groups[0]?.id ?? null);
  const activeParagraphId = ref<string | null>(null);
  const selectedParagraphIds = ref<string[]>([]);
  const toast = ref<{ text: string; tone: "success" | "warning" | "neutral" }>({
    text: "",
    tone: "neutral",
  });
  let toastTimer: number | undefined;

  watch(
    state,
    (value) => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    },
    { deep: true },
  );

  function showToast(
    text: string,
    tone: "success" | "warning" | "neutral" = "success",
  ) {
    toast.value = { text, tone };
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.value = { ...toast.value, text: "" };
    }, 3200);
  }

  function snapshot(label: string): UndoEntry {
    return {
      id: createId("undo"),
      label,
      at: new Date().toISOString(),
      snapshot: clone(state),
    };
  }

  function pushUndo(label: string) {
    undoStack.value.push(snapshot(label));
    if (undoStack.value.length > MAX_HISTORY) undoStack.value.shift();
    redoStack.value = [];
  }

  function replaceState(next: WorkspaceState) {
    Object.assign(state, next);
  }

  function undo() {
    const entry = undoStack.value.pop();
    if (!entry) {
      showToast("没有可撤销的操作", "neutral");
      return;
    }
    redoStack.value.push(snapshot(`重做 ${entry.label}`));
    replaceState(entry.snapshot);
    selectedGroupIds.value = [];
    showToast(`已撤销：${entry.label}`, "success");
  }

  function redo() {
    const entry = redoStack.value.pop();
    if (!entry) {
      showToast("没有可重做的操作", "neutral");
      return;
    }
    undoStack.value.push(snapshot(`撤销 ${entry.label}`));
    replaceState(entry.snapshot);
    selectedGroupIds.value = [];
    showToast(`已重做：${entry.label}`, "success");
  }

  function toggleGroupSelection(groupId: string) {
    if (selectedGroupIds.value.includes(groupId)) {
      selectedGroupIds.value = selectedGroupIds.value.filter(
        (id) => id !== groupId,
      );
    } else {
      selectedGroupIds.value = [...selectedGroupIds.value, groupId];
    }
    activeGroupId.value = groupId;
  }

  function clearGroupSelection() {
    selectedGroupIds.value = [];
  }

  function selectAllGroups(groupIds: string[]) {
    selectedGroupIds.value = [...groupIds];
  }

  function focusGroup(groupId: string, paragraphId?: string) {
    activeGroupId.value = groupId;
    activeParagraphId.value = paragraphId ?? null;
    document
      .querySelector(`[data-group-id="${groupId}"]`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function focusParagraph(paragraphId: string) {
    activeParagraphId.value = paragraphId;
    document
      .querySelector(`[data-paragraph-id="${paragraphId}"]`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function mergeGroups(input: MergeInput) {
    if (input.groupIds.length < 2) {
      showToast("至少选择两个意见组", "warning");
      return;
    }
    pushUndo(`合并 ${input.groupIds.length} 个意见组`);
    const beforeCount = state.groups.length;
    const next = mergeOpinionGroups(state, input);
    replaceState(next);
    selectedGroupIds.value = [];
    activeGroupId.value = state.groups.find((group) =>
      group.mergeInfo?.sourceGroupIds.some((id) => input.groupIds.includes(id)),
    )?.id ?? null;
    showToast(
      `已合并 ${input.groupIds.length} 组，意见组由 ${beforeCount} 组变为 ${state.groups.length} 组`,
    );
  }

  function splitGroup(input: SplitInput) {
    pushUndo(`拆分意见组`);
    const next = splitOpinionGroup(state, input);
    replaceState(next);
    activeGroupId.value = input.groupId;
    initialiseSelectionAfterGroupChange();
    showToast("拆分完成，所有来源成员均已保留");
  }

  function moveGroup(groupId: string, direction: -1 | 1) {
    const next = moveGroupInState(state, groupId, direction);
    if (next === state) return;
    pushUndo("调整意见组顺序");
    replaceState(next);
    activeGroupId.value = groupId;
    showToast("意见组顺序已更新");
  }

  function initialiseSelectionAfterGroupChange() {
    if (!state.groups.some((group) => group.id === activeGroupId.value)) {
      activeGroupId.value = state.groups[0]?.id ?? null;
    }
  }

  function moveParagraphSelection(
    paragraphIds: string[],
    targetSectionId: string,
  ) {
    if (!paragraphIds.length) return;
    const section = state.document.sections.find(
      (item) => item.id === targetSectionId,
    );
    if (!section) return;
    pushUndo(`批量移动 ${paragraphIds.length} 个段落`);
    const beforeAnnotations = clone(state.annotations);
    const selected = new Set(paragraphIds);
    const moved = state.document.paragraphs.filter((paragraph) =>
      selected.has(paragraph.id),
    );
    const targetParagraphs = state.document.paragraphs.filter(
      (paragraph) =>
        paragraph.sectionId === targetSectionId && !selected.has(paragraph.id),
    );
    let targetOrder =
      targetParagraphs.reduce(
        (maximum, paragraph) => Math.max(maximum, paragraph.order),
        0,
      ) + 1;
    const movedWithSection = moved.map((paragraph) => ({
      ...paragraph,
      sectionId: targetSectionId,
      order: targetOrder++,
    }));
    let documentParagraphs = state.document.paragraphs.map((paragraph) => {
      const replacement = movedWithSection.find(
        (item) => item.id === paragraph.id,
      );
      return replacement ?? paragraph;
    });
    documentParagraphs = normalizeDocumentOrders(documentParagraphs);
    const nextDocument: ReviewDocument = {
      ...state.document,
      paragraphs: documentParagraphs,
      updatedAt: new Date().toISOString(),
    };
    let next = resolveAllAnchors(
      {
        ...state,
        document: nextDocument,
        updatedAt: nextDocument.updatedAt,
      },
      nextDocument.updatedAt,
    );
    next = recordAnchorResolution(next, beforeAnnotations, nextDocument.updatedAt);
    replaceState(next);
    selectedParagraphIds.value = [];
    showToast(
      `已将 ${paragraphIds.length} 个段落移至「${section.title}」，批注锚点已重新解析`,
    );
  }

  function normalizeDocumentOrders(
    paragraphs: ReviewDocument["paragraphs"],
  ): ReviewDocument["paragraphs"] {
    const sectionOrder = new Map(
      state.document.sections.map((section, index) => [section.id, index]),
    );
    return [...paragraphs]
      .sort((left, right) => {
        const leftSection = sectionOrder.get(left.sectionId) ?? 99;
        const rightSection = sectionOrder.get(right.sectionId) ?? 99;
        return leftSection - rightSection || left.order - right.order;
      })
      .map((paragraph, index) => ({ ...paragraph, order: index + 1 }));
  }

  function updateParagraphText(paragraphId: string, text: string) {
    const paragraph = state.document.paragraphs.find(
      (item) => item.id === paragraphId,
    );
    if (!paragraph || paragraph.text === text) return;
    pushUndo("编辑段落文本");
    const beforeAnnotations = clone(state.annotations);
    const at = new Date().toISOString();
    const nextDocument: ReviewDocument = {
      ...state.document,
      paragraphs: state.document.paragraphs.map((item) =>
        item.id === paragraphId ? { ...item, text } : item,
      ),
      updatedAt: at,
    };
    let next = resolveAllAnchors(
      { ...state, document: nextDocument, updatedAt: at },
      at,
    );
    next = recordAnchorResolution(next, beforeAnnotations, at);
    replaceState(next);
    showToast("段落已更新，相关批注已完成重定位检查");
  }

  function toggleParagraphSelection(paragraphId: string) {
    if (selectedParagraphIds.value.includes(paragraphId)) {
      selectedParagraphIds.value = selectedParagraphIds.value.filter(
        (id) => id !== paragraphId,
      );
    } else {
      selectedParagraphIds.value = [...selectedParagraphIds.value, paragraphId];
    }
  }

  function clearParagraphSelection() {
    selectedParagraphIds.value = [];
  }

  function importAnnotations(raw: string): ImportResult {
    const payload = parseImportPayload(raw);
    pushUndo(`导入 ${payload.annotations.length} 条批注`);
    const at = new Date().toISOString();
    const reviewers = clone(state.reviewers);
    let nextGroupNumber = state.nextGroupNumber;
    let reviewerCount = 0;
    const annotations: ReviewAnnotation[] = [];
    const groups: OpinionGroup[] = [];
    const orderedParagraphs = [...state.document.paragraphs].sort(
      (left, right) => {
        const leftSection = state.document.sections.findIndex(
          (section) => section.id === left.sectionId,
        );
        const rightSection = state.document.sections.findIndex(
          (section) => section.id === right.sectionId,
        );
        return leftSection - rightSection || left.order - right.order;
      },
    );

    for (const [index, item] of payload.annotations.entries()) {
      let reviewer = reviewers.find(
        (candidate) => candidate.name === item.reviewer.trim(),
      );
      if (!reviewer) {
        const palette = [
          ["#2f6f68", "#e3f0ed"],
          ["#b75b3f", "#f7e9e3"],
          ["#4c68a8", "#e8ecf8"],
          ["#8c5a96", "#f1e8f3"],
          ["#8f6b2f", "#f4eddf"],
        ][reviewers.length % 5];
        reviewer = {
          id: createId("reviewer"),
          name: item.reviewer.trim() || `审稿人 ${reviewers.length + 1}`,
          initials: (item.reviewer.trim() || "审").slice(0, 1),
          role: "外审专家",
          color: palette[0],
          tint: palette[1],
        };
        reviewers.push(reviewer);
        reviewerCount += 1;
      }
      const paragraph =
        typeof item.paragraph === "string"
          ? state.document.paragraphs.find(
              (candidate) =>
                candidate.id === item.paragraph ||
                candidate.id.endsWith(item.paragraph as string),
            )
          : orderedParagraphs[Math.max(0, item.paragraph - 1)];
      const annotationId = createId("annotation");
      const quote = item.quote.trim();
      const paragraphId = paragraph?.id ?? state.document.paragraphs[0]?.id ?? "";
      const start = paragraph?.text.indexOf(quote) ?? -1;
      const annotation: ReviewAnnotation = {
        id: annotationId,
        reviewerId: reviewer.id,
        paragraphId,
        quote,
        comment: item.comment.trim(),
        tags: item.tags.length ? uniqueTags(item.tags) : ["未分类"],
        createdAt: at,
        anchor: {
          paragraphId,
          quote,
          start: Math.max(0, start),
          end: start >= 0 ? start + quote.length : 0,
          resolvedText: start >= 0 ? quote : "",
          sectionIdAtCreation: paragraph?.sectionId ?? "",
          orderAtCreation: paragraph?.order ?? 0,
          lastResolvedAt: at,
        },
        anchorStatus: start >= 0 ? "active" : "invalid",
        anchorNote: start >= 0 ? "" : "导入的引用文本未在当前文档中找到。",
      };
      annotations.push(annotation);
      const groupNumber = nextGroupNumber++;
      const groupId = `group-${String(groupNumber).padStart(2, "0")}`;
      const title =
        item.comment.trim().slice(0, 24) +
        (item.comment.trim().length > 24 ? "…" : "");
      groups.push({
        id: groupId,
        title: title || `导入意见 ${index + 1}`,
        summary: "由外部批注导入，尚未与其他意见合并。",
        tags: [...annotation.tags],
        order: state.groups.length + index + 1,
        members: [
          {
            annotationId,
            sourceGroupId: groupId,
            sourceGroupTitle: title,
            reviewerId: reviewer.id,
            reviewerName: reviewer.name,
            reviewerInitials: reviewer.initials,
            reviewerColor: reviewer.color,
            quote,
            comment: item.comment.trim(),
            tags: [...annotation.tags],
            anchorStatus: annotation.anchorStatus,
            anchorNote: annotation.anchorNote,
            addedAt: at,
          },
        ],
        createdAt: at,
        updatedAt: at,
      });
    }

    const nextBase: WorkspaceState = {
      ...state,
      schemaVersion: 1,
      reviewers,
      annotations: [...state.annotations, ...annotations],
      groups: [...state.groups, ...groups],
      decisions: [
        {
          id: createId("decision"),
          type: "import",
          title: `导入 ${annotations.length} 条批注`,
          at,
          groupIds: groups.map((group) => group.id),
          memberIds: annotations.map((annotation) => annotation.id),
          detail: `新增 ${reviewers.length - state.reviewers.length} 位审稿人，按批注逐条建立意见组。`,
        },
        ...state.decisions,
      ],
      nextGroupNumber,
      updatedAt: at,
    };
    const next = resolveAllAnchors(nextBase, at);
    replaceState(next);
    activeGroupId.value = next.groups[next.groups.length - 1]?.id ?? null;

    const result = {
      annotations: annotations.length,
      reviewers: reviewerCount,
      invalidAnchors: annotations.filter(
        (annotation) => annotation.anchorStatus === "invalid",
      ).length,
    };
    showToast(
      `已导入 ${result.annotations} 条批注${result.invalidAnchors ? `，${result.invalidAnchors} 条需人工复核` : ""}`,
      result.invalidAnchors ? "warning" : "success",
    );
    return result;
  }

  function resetDemo() {
    pushUndo("恢复演示数据");
    replaceState(createSeedState());
    selectedGroupIds.value = [];
    activeGroupId.value = state.groups[0]?.id ?? null;
    showToast("已恢复内置演示数据", "neutral");
  }

  const report = computed(() => buildExportReport(state));
  const unmergedCount = computed(
    () => state.groups.filter((group) => group.members.length === 1).length,
  );
  const invalidCount = computed(
    () =>
      state.annotations.filter(
        (annotation) => annotation.anchorStatus === "invalid",
      ).length,
  );
  const relocatedCount = computed(
    () =>
      state.annotations.filter(
        (annotation) => annotation.anchorStatus === "relocated",
      ).length,
  );
  const allMembers = computed<GroupMember[]>(() =>
    state.groups.flatMap((group) =>
      group.members.map((member) => ({
        ...member,
        sourceGroupTitle: group.title,
      })),
    ),
  );
  const lastMergeLabel = computed(() => {
    const entry = [...undoStack.value]
      .reverse()
      .find((item) => item.label.includes("合并"));
    return entry ? formatDateTime(entry.at) : "";
  });

  function statusCounts(): Record<AnchorStatus, number> {
    return state.annotations.reduce<Record<AnchorStatus, number>>(
      (counts, annotation) => {
        counts[annotation.anchorStatus] += 1;
        return counts;
      },
      { active: 0, relocated: 0, invalid: 0 },
    );
  }

  function exportMarkdown(): string {
    return reportToMarkdown(report.value);
  }

  onBeforeUnmount(() => window.clearTimeout(toastTimer));

  return {
    state,
    report,
    undoStack,
    redoStack,
    selectedGroupIds,
    activeGroupId,
    activeParagraphId,
    selectedParagraphIds,
    toast,
    unmergedCount,
    invalidCount,
    relocatedCount,
    allMembers,
    lastMergeLabel,
    undo,
    redo,
    toggleGroupSelection,
    clearGroupSelection,
    selectAllGroups,
    focusGroup,
    focusParagraph,
    mergeGroups,
    splitGroup,
    moveGroup,
    moveParagraphSelection,
    updateParagraphText,
    toggleParagraphSelection,
    clearParagraphSelection,
    importAnnotations,
    resetDemo,
    showToast,
    statusCounts,
    exportMarkdown,
  };
}

function uniqueTags(tags: string[]): string[] {
  return [...new Set(tags.map((tag) => tag.trim()).filter(Boolean))];
}

export function parseImportPayload(raw: string): ImportPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("JSON 格式不正确，请检查括号、引号与逗号。");
  }
  if (!parsed || typeof parsed !== "object") {
    throw new Error("导入内容必须是 JSON 对象。");
  }
  const payload = parsed as Partial<ImportPayload>;
  if (!Array.isArray(payload.annotations)) {
    throw new Error("缺少 annotations 数组。");
  }
  const annotations = payload.annotations.map((item, index) => {
    if (!item || typeof item !== "object") {
      throw new Error(`第 ${index + 1} 条批注格式不正确。`);
    }
    if (!item.reviewer || typeof item.reviewer !== "string") {
      throw new Error(`第 ${index + 1} 条批注缺少 reviewer。`);
    }
    if (typeof item.comment !== "string" || !item.comment.trim()) {
      throw new Error(`第 ${index + 1} 条批注缺少 comment。`);
    }
    if (item.paragraph === undefined || item.paragraph === null) {
      throw new Error(`第 ${index + 1} 条批注缺少 paragraph。`);
    }
    return {
      reviewer: item.reviewer,
      paragraph: item.paragraph,
      quote: typeof item.quote === "string" ? item.quote : "",
      comment: item.comment,
      tags: Array.isArray(item.tags)
        ? item.tags.filter((tag): tag is string => typeof tag === "string")
        : [],
    } satisfies ImportPayload["annotations"][number];
  });
  return {
    reviewers: Array.isArray(payload.reviewers) ? payload.reviewers : [],
    annotations,
  };
}

export { createSeedState };
