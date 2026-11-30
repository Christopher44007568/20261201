<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { AlertTriangle, CheckCircle2, Info } from "lucide-vue-next";
import AppHeader from "./components/AppHeader.vue";
import DocumentPanel from "./components/DocumentPanel.vue";
import ExportDialog from "./components/ExportDialog.vue";
import ImportDialog from "./components/ImportDialog.vue";
import MergeDialog from "./components/MergeDialog.vue";
import OpinionPanel from "./components/OpinionPanel.vue";
import SplitDialog from "./components/SplitDialog.vue";
import WorkspaceSidebar from "./components/WorkspaceSidebar.vue";
import { useReviewWorkspace } from "./composables/useReviewWorkspace";
import { formatDateTime } from "./domain";
import type { MergeInput, SplitInput } from "./types";

const workspace = useReviewWorkspace();
const {
  state,
  report,
  undoStack,
  redoStack,
  selectedGroupIds,
  activeGroupId,
  activeParagraphId,
  selectedParagraphIds,
  toast,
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
} = workspace;

const activeTag = ref("");
const showImport = ref(false);
const showExport = ref(false);
const mergeGroupIds = ref<string[] | null>(null);
const splitGroupId = ref<string | null>(null);

const mergeSelection = computed(() =>
  state.groups.filter((group) => mergeGroupIds.value?.includes(group.id)),
);
const splitTarget = computed(() =>
  state.groups.find((group) => group.id === splitGroupId.value),
);

function jumpSection(sectionId: string) {
  document
    .getElementById(sectionId)
    ?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function handleSelectGroup(groupId: string, paragraphId?: string) {
  activeGroupId.value = groupId;
  if (paragraphId) activeParagraphId.value = paragraphId;
  document
    .querySelector(`[data-group-id="${groupId}"]`)
    ?.scrollIntoView({ behavior: "smooth", block: "center" });
}

function handleFocusGroup(groupId: string) {
  const group = state.groups.find((item) => item.id === groupId);
  const member = group?.members[0];
  const annotation = state.annotations.find(
    (item) => item.id === member?.annotationId,
  );
  if (annotation) focusParagraph(annotation.paragraphId);
  focusGroup(groupId, annotation?.paragraphId);
}

function toggleTag(tag: string) {
  activeTag.value = activeTag.value === tag ? "" : tag;
}

function openMerge(groupIds: string[]) {
  if (groupIds.length < 2) {
    showToast("至少选择两个意见组再合并", "warning");
    return;
  }
  mergeGroupIds.value = [...groupIds];
}

function confirmMerge(input: MergeInput) {
  mergeGroups(input);
  mergeGroupIds.value = null;
}

function openSplit(groupId: string) {
  splitGroupId.value = groupId;
}

function confirmSplit(input: SplitInput) {
  try {
    splitGroup(input);
  } catch (error) {
    showToast(
      error instanceof Error ? error.message : "拆分失败，请检查成员选择",
      "warning",
    );
  }
  splitGroupId.value = null;
}

function handleImport(raw: string) {
  try {
    importAnnotations(raw);
    showImport.value = false;
  } catch (error) {
    showToast(
      error instanceof Error ? error.message : "导入失败，请检查 JSON",
      "warning",
    );
  }
}

function onGlobalKeydown(event: KeyboardEvent) {
  const command = event.metaKey || event.ctrlKey;
  if (!command || event.key.toLowerCase() !== "z") return;
  const target = event.target as HTMLElement | null;
  if (
    target?.tagName === "INPUT" ||
    target?.tagName === "TEXTAREA" ||
    target?.isContentEditable
  ) {
    return;
  }
  event.preventDefault();
  if (event.shiftKey) redo();
  else undo();
}

onMounted(() => window.addEventListener("keydown", onGlobalKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", onGlobalKeydown));
</script>

<template>
  <div class="app-shell">
    <AppHeader
      :undo-count="undoStack.length"
      :redo-count="redoStack.length"
      :document-title="state.document.title"
      :updated-label="`${formatDateTime(state.document.updatedAt)} 保存`"
      @import="showImport = true"
      @export="showExport = true"
      @undo="undo"
      @redo="redo"
      @reset="resetDemo"
    />

    <div class="workspace-grid">
      <WorkspaceSidebar
        :document="state.document"
        :reviewers="state.reviewers"
        :annotations="state.annotations"
        :groups="state.groups"
        :active-tag="activeTag"
        @jump-section="jumpSection"
        @toggle-tag="toggleTag"
      />

      <DocumentPanel
        :document="state.document"
        :annotations="state.annotations"
        :reviewers="state.reviewers"
        :groups="state.groups"
        :active-group-id="activeGroupId"
        :active-paragraph-id="activeParagraphId"
        :selected-paragraph-ids="selectedParagraphIds"
        @select-group="handleSelectGroup"
        @update-text="updateParagraphText"
        @toggle-paragraph="toggleParagraphSelection"
        @clear-paragraph-selection="clearParagraphSelection"
        @move-selection="moveParagraphSelection"
      />

      <OpinionPanel
        :groups="state.groups"
        :annotations="state.annotations"
        :selected-group-ids="selectedGroupIds"
        :active-group-id="activeGroupId"
        :active-tag="activeTag"
        @select="handleSelectGroup"
        @toggle-selection="toggleGroupSelection"
        @select-all="selectAllGroups"
        @clear-selection="clearGroupSelection"
        @merge="openMerge"
        @split="openSplit"
        @move="moveGroup"
        @focus="handleFocusGroup"
        @clear-tag="activeTag = ''"
      />
    </div>

    <MergeDialog
      v-if="mergeGroupIds && mergeSelection.length >= 2"
      :groups="mergeSelection"
      @close="mergeGroupIds = null"
      @confirm="confirmMerge"
    />

    <SplitDialog
      v-if="splitTarget"
      :group="splitTarget"
      @close="splitGroupId = null"
      @confirm="confirmSplit"
    />

    <ImportDialog
      v-if="showImport"
      @close="showImport = false"
      @confirm="handleImport"
    />

    <ExportDialog
      v-if="showExport"
      :report="report"
      @close="showExport = false"
    />

    <Transition name="toast">
      <div v-if="toast.text" class="toast-message" :class="toast.tone">
        <CheckCircle2 v-if="toast.tone === 'success'" :size="17" />
        <AlertTriangle v-else-if="toast.tone === 'warning'" :size="17" />
        <Info v-else :size="17" />
        <span>{{ toast.text }}</span>
      </div>
    </Transition>
  </div>
</template>
