<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  CircleDot,
  FilePenLine,
  Layers3,
  ListFilter,
  LocateFixed,
  MapPin,
  MoveRight,
  Pencil,
  X,
} from "lucide-vue-next";
import ModalShell from "./ModalShell.vue";
import type {
  OpinionGroup,
  ReviewAnnotation,
  ReviewDocument,
  Reviewer,
} from "../types";

interface Segment {
  text: string;
  annotationIds: string[];
  groupId: string;
  active: boolean;
  overlap: boolean;
  color: string;
  tint: string;
}

const props = defineProps<{
  document: ReviewDocument;
  annotations: ReviewAnnotation[];
  reviewers: Reviewer[];
  groups: OpinionGroup[];
  activeGroupId: string | null;
  activeParagraphId: string | null;
  selectedParagraphIds: string[];
}>();

const emit = defineEmits<{
  selectGroup: [groupId: string, paragraphId: string];
  updateText: [paragraphId: string, text: string];
  toggleParagraph: [paragraphId: string];
  clearParagraphSelection: [];
  moveSelection: [paragraphIds: string[], sectionId: string];
}>();

const organizeMode = ref(false);
const moveTargetSectionId = ref(
  props.document.sections[props.document.sections.length - 1]?.id ?? "",
);
const editingParagraphId = ref<string | null>(null);
const editText = ref("");

const reviewerMap = computed(
  () => new Map(props.reviewers.map((reviewer) => [reviewer.id, reviewer])),
);

const groupByAnnotation = computed(() => {
  const map = new Map<string, OpinionGroup>();
  props.groups.forEach((group) => {
    group.members.forEach((member) => map.set(member.annotationId, group));
  });
  return map;
});

const annotationMap = computed(
  () => new Map(props.annotations.map((annotation) => [annotation.id, annotation])),
);

const statusTotals = computed(() => ({
  active: props.annotations.filter((item) => item.anchorStatus === "active")
    .length,
  relocated: props.annotations.filter(
    (item) => item.anchorStatus === "relocated",
  ).length,
  invalid: props.annotations.filter((item) => item.anchorStatus === "invalid")
    .length,
}));

const editableParagraph = computed(() =>
  props.document.paragraphs.find(
    (paragraph) => paragraph.id === editingParagraphId.value,
  ),
);

watch(
  () => props.document.sections,
  (sections) => {
    if (!sections.some((section) => section.id === moveTargetSectionId.value)) {
      moveTargetSectionId.value = sections[0]?.id ?? "";
    }
  },
);

function paragraphsFor(sectionId: string) {
  return props.document.paragraphs
    .filter((paragraph) => paragraph.sectionId === sectionId)
    .sort((left, right) => left.order - right.order);
}

function annotationsFor(paragraphId: string) {
  return props.annotations.filter(
    (annotation) => annotation.paragraphId === paragraphId,
  );
}

function reviewerFor(annotation: ReviewAnnotation) {
  return reviewerMap.value.get(annotation.reviewerId);
}

function groupFor(annotation: ReviewAnnotation) {
  return groupByAnnotation.value.get(annotation.id);
}

function selectAnnotation(annotation: ReviewAnnotation) {
  const group = groupFor(annotation);
  if (!group) return;
  emit("selectGroup", group.id, annotation.paragraphId);
}

function segmentsFor(
  paragraphId: string,
  text: string,
): Segment[] {
  const located = annotationsFor(paragraphId).filter(
    (annotation) =>
      annotation.anchorStatus !== "invalid" &&
      annotation.anchor.end > annotation.anchor.start &&
      annotation.anchor.start >= 0,
  );
  if (!located.length) {
    return [
      {
        text,
        annotationIds: [],
        groupId: "",
        active: false,
        overlap: false,
        color: "",
        tint: "",
      },
    ];
  }
  const boundaries = new Set<number>([0, text.length]);
  located.forEach((annotation) => {
    boundaries.add(Math.max(0, annotation.anchor.start));
    boundaries.add(Math.min(text.length, annotation.anchor.end));
  });
  const sorted = [...boundaries].sort((left, right) => left - right);
  const segments: Segment[] = [];
  for (let index = 0; index < sorted.length - 1; index += 1) {
    const start = sorted[index];
    const end = sorted[index + 1];
    if (end <= start) continue;
    const covering = located.filter(
      (annotation) =>
        annotation.anchor.start <= start && annotation.anchor.end >= end,
    );
    if (!covering.length) {
      segments.push({
        text: text.slice(start, end),
        annotationIds: [],
        groupId: "",
        active: false,
        overlap: false,
        color: "",
        tint: "",
      });
      continue;
    }
    const primary = covering[0];
    const primaryGroup = groupFor(primary);
    const groupIds = new Set(
      covering.flatMap((annotation) => {
        const group = groupFor(annotation);
        return group ? [group.id] : [];
      }),
    );
    const reviewer = reviewerFor(primary);
    segments.push({
      text: text.slice(start, end),
      annotationIds: covering.map((annotation) => annotation.id),
      groupId: primaryGroup?.id ?? "",
      active:
        primaryGroup?.id === props.activeGroupId ||
        covering.some((annotation) => groupFor(annotation)?.id === props.activeGroupId),
      overlap: groupIds.size > 1 || covering.length > 1,
      color: reviewer?.color ?? "#b75b3f",
      tint: reviewer?.tint ?? "#f7e9e3",
    });
  }
  return segments;
}

function toggleSelectAll() {
  const allSelected =
    props.selectedParagraphIds.length === props.document.paragraphs.length;
  props.document.paragraphs.forEach((paragraph) => {
    const selected = props.selectedParagraphIds.includes(paragraph.id);
    if (allSelected && selected) emit("toggleParagraph", paragraph.id);
    if (!allSelected && !selected) emit("toggleParagraph", paragraph.id);
  });
}

function openEditor(paragraphId: string) {
  const paragraph = props.document.paragraphs.find(
    (item) => item.id === paragraphId,
  );
  if (!paragraph) return;
  editingParagraphId.value = paragraphId;
  editText.value = paragraph.text;
  nextTick(() => {
    document.querySelector<HTMLTextAreaElement>(".paragraph-editor")?.focus();
  });
}

function saveParagraph() {
  if (!editingParagraphId.value || !editText.value.trim()) return;
  emit("updateText", editingParagraphId.value, editText.value.trim());
  editingParagraphId.value = null;
}

function applyMove() {
  if (!props.selectedParagraphIds.length || !moveTargetSectionId.value) return;
  emit(
    "moveSelection",
    [...props.selectedParagraphIds],
    moveTargetSectionId.value,
  );
}
</script>

<template>
  <main class="document-column">
    <div class="document-toolbar">
      <div class="toolbar-tabs">
        <button class="toolbar-tab active" type="button">正文</button>
        <button class="toolbar-tab" type="button">
          批注
          <span>{{ annotations.length }}</span>
        </button>
      </div>
      <div class="toolbar-actions">
        <span class="anchor-summary" :class="{ warning: statusTotals.invalid }">
          <LocateFixed :size="14" />
          {{ annotations.length - statusTotals.invalid }} 可定位
          <template v-if="statusTotals.invalid">
            · {{ statusTotals.invalid }} 失效
          </template>
        </span>
        <button
          class="button button-small"
          :class="{ 'button-active': organizeMode }"
          type="button"
          @click="organizeMode = !organizeMode"
        >
          <ListFilter :size="15" />
          {{ organizeMode ? "完成整理" : "整理段落" }}
        </button>
      </div>
    </div>

    <div v-if="organizeMode" class="organize-bar">
      <div class="organize-summary">
        <Layers3 :size="16" />
        <strong>{{ selectedParagraphIds.length }}</strong>
        <span>个段落已选</span>
        <button class="text-button" type="button" @click="toggleSelectAll">
          {{ selectedParagraphIds.length === document.paragraphs.length ? "取消全选" : "全选" }}
        </button>
        <button
          v-if="selectedParagraphIds.length"
          class="text-button muted"
          type="button"
          @click="emit('clearParagraphSelection')"
        >
          清空
        </button>
      </div>
      <div class="organize-actions">
        <label class="section-select">
          <MoveRight :size="14" />
          <select v-model="moveTargetSectionId" aria-label="目标章节">
            <option
              v-for="section in document.sections"
              :key="section.id"
              :value="section.id"
            >
              移至 {{ section.title }}
            </option>
          </select>
          <ChevronDown :size="13" />
        </label>
        <button
          class="button button-small button-primary"
          type="button"
          :disabled="!selectedParagraphIds.length"
          @click="applyMove"
        >
          移动并重算锚点
        </button>
      </div>
    </div>

    <div class="document-scroll">
      <article class="paper">
        <header class="paper-header">
          <div class="paper-kicker">
            <span>RESEARCH ARTICLE</span>
            <i />
            <span>持续更新中</span>
          </div>
          <h1>{{ document.title }}</h1>
          <p class="paper-subtitle">{{ document.subtitle }}</p>
          <div class="paper-meta">
            <span>{{ document.author }}</span>
            <span class="meta-divider" />
            <span>{{ document.version }}</span>
            <span class="meta-divider" />
            <span>{{ document.paragraphs.length }} 个段落</span>
            <span class="review-state">
              <CircleDot :size="13" />
              评审中
            </span>
          </div>
          <div class="paper-status-row">
            <span class="status-pill good">
              <Check :size="13" />
              {{ statusTotals.active }} 条稳定锚点
            </span>
            <span v-if="statusTotals.relocated" class="status-pill relocated">
              <MapPin :size="13" />
              {{ statusTotals.relocated }} 条已重定位
            </span>
            <span v-if="statusTotals.invalid" class="status-pill invalid">
              <AlertTriangle :size="13" />
              {{ statusTotals.invalid }} 条明确失效
            </span>
          </div>
        </header>

        <section
          v-for="section in document.sections"
          :id="section.id"
          :key="section.id"
          class="paper-section"
        >
          <div class="section-heading">
            <span>{{ section.number }}</span>
            <h2>{{ section.title }}</h2>
            <i />
          </div>

          <div
            v-for="paragraph in paragraphsFor(section.id)"
            :key="paragraph.id"
            class="paragraph-row"
            :class="{
              selected: selectedParagraphIds.includes(paragraph.id),
              focused: activeParagraphId === paragraph.id,
              organizing: organizeMode,
            }"
            :data-paragraph-id="paragraph.id"
          >
            <button
              v-if="organizeMode"
              class="paragraph-check"
              type="button"
              :aria-label="`选择第 ${paragraph.order} 段`"
              @click="emit('toggleParagraph', paragraph.id)"
            >
              <span v-if="selectedParagraphIds.includes(paragraph.id)">
                <Check :size="12" />
              </span>
            </button>
            <div class="paragraph-body">
              <p :class="['paper-paragraph', paragraph.kind]">
                <template
                  v-for="(segment, segmentIndex) in segmentsFor(paragraph.id, paragraph.text)"
                  :key="`${paragraph.id}-${segmentIndex}`"
                >
                  <span v-if="!segment.annotationIds.length">{{
                    segment.text
                  }}</span>
                  <button
                    v-else
                    class="quote-mark"
                    :class="{ active: segment.active, overlap: segment.overlap }"
                    :style="{
                      '--mark-color': segment.color,
                      '--mark-tint': segment.tint,
                    }"
                    type="button"
                    :title="
                      segment.overlap
                        ? '此处有重叠批注，点击查看意见组'
                        : '点击定位相关意见组'
                    "
                    @click="selectAnnotation(annotationMap.get(segment.annotationIds[0])!)"
                  >
                    {{ segment.text }}
                    <sup v-if="segment.overlap" class="overlap-badge">重叠</sup>
                  </button>
                </template>
              </p>
              <button
                class="paragraph-edit"
                type="button"
                title="编辑本段文字"
                @click="openEditor(paragraph.id)"
              >
                <Pencil :size="13" />
              </button>
            </div>
            <div class="annotation-gutter">
              <button
                v-for="annotation in annotationsFor(paragraph.id)"
                :key="annotation.id"
                class="gutter-marker"
                :class="annotation.anchorStatus"
                :style="{
                  '--reviewer-color': reviewerFor(annotation)?.color,
                  '--reviewer-tint': reviewerFor(annotation)?.tint,
                }"
                type="button"
                :title="`${reviewerFor(annotation)?.name}：${annotation.comment}`"
                @click="selectAnnotation(annotation)"
              >
                <AlertTriangle
                  v-if="annotation.anchorStatus === 'invalid'"
                  :size="13"
                />
                <MapPin
                  v-else-if="annotation.anchorStatus === 'relocated'"
                  :size="13"
                />
                <span v-else>{{ reviewerFor(annotation)?.initials }}</span>
              </button>
            </div>
            <div
              v-if="annotationsFor(paragraph.id).some((item) => item.anchorStatus === 'invalid')"
              class="paragraph-anchor-warning"
            >
              <AlertTriangle :size="12" />
              有
              {{
                annotationsFor(paragraph.id).filter(
                  (item) => item.anchorStatus === "invalid",
                ).length
              }}
              条批注引用已失效，原表述仍保留在意见组中
            </div>
          </div>
        </section>

        <footer class="paper-footer">
          <span>城市空间实验室 · 工作稿</span>
          <span>— {{ document.version }} —</span>
        </footer>
      </article>
    </div>

    <ModalShell
      v-if="editableParagraph"
      title="编辑段落"
      eyebrow="DOCUMENT EDIT"
      subtitle="保存后会重新解析全部批注。轻微文字改动将模糊重定位；引用被移除时会明确标记失效。"
      width="660px"
      @close="editingParagraphId = null"
    >
      <div class="editor-context">
        <FilePenLine :size="16" />
        <span>第 {{ editableParagraph.order }} 段</span>
        <span class="editor-risk">
          {{ annotationsFor(editableParagraph.id).length }} 条批注关联此段
        </span>
      </div>
      <textarea
        v-model="editText"
        class="paragraph-editor"
        rows="7"
        aria-label="段落正文"
      />
      <p class="editor-hint">
        原始引用文本不会被覆盖；系统只更新当前位置与定位状态。
      </p>
      <template #footer>
        <button class="button button-ghost" type="button" @click="editingParagraphId = null">
          <X :size="15" />
          取消
        </button>
        <button
          class="button button-primary"
          type="button"
          :disabled="!editText.trim()"
          @click="saveParagraph"
        >
          <LocateFixed :size="15" />
          保存并检查锚点
        </button>
      </template>
    </ModalShell>
  </main>
</template>
