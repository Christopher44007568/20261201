<script setup lang="ts">
import { computed } from 'vue'
import AlignmentBoard from './components/AlignmentBoard.vue'
import AppIcon from './components/AppIcon.vue'
import InspectorPanel from './components/InspectorPanel.vue'
import MetricStrip from './components/MetricStrip.vue'
import ToastNotice from './components/ToastNotice.vue'
import TopBar from './components/TopBar.vue'
import { useDesk } from './composables/useDesk'
import type { DraftEdit } from './types'

const {
  state,
  lastScope,
  toast,
  pulseGroupId,
  selectedHeadingId,
  selectedHeading,
  selectedGroup,
  selectedGroupForMerge,
  groupViews,
  stats,
  canUndo,
  canRedo,
  selectGroup,
  selectHeading,
  toggleGroupForMerge,
  clearMergeSelection,
  updateHeading,
  splitHeading,
  mergeSelectedGroups,
  confirmGroup,
  toggleGroupLock,
  undo,
  redo,
  resetWorkspace,
  exportReport,
} = useDesk()

const zhCount = computed(() => state.headings.filter((heading) => heading.docId === 'zh').length)
const enCount = computed(() => state.headings.filter((heading) => heading.docId === 'en').length)

function handleUpdate(headingId: string, draft: DraftEdit) {
  updateHeading(headingId, draft)
}
</script>

<template>
  <div class="app-shell">
    <TopBar
      :can-undo="canUndo"
      :can-redo="canRedo"
      :revision="state.revision"
      @undo="undo"
      @redo="redo"
      @reset="resetWorkspace"
      @export="exportReport"
    />

    <main class="workspace">
      <section class="workspace-intro">
        <div class="intro-copy">
          <div class="intro-kicker">
            <span class="kicker-line"></span>
            BILINGUAL STRUCTURE / WORKSPACE 04
          </div>
          <h1>双语文档结构对齐台</h1>
          <p>逐级校验标题、编号与正文锚点，让两份目录始终指向同一结构。</p>
        </div>

        <div class="document-pair">
          <div class="document-chip">
            <span class="file-tile zh"><AppIcon name="file" :size="16" /></span>
            <div>
              <strong>产品使用指南</strong>
              <span>zh-CN · {{ zhCount }} 个标题</span>
            </div>
          </div>
          <div class="pair-arrow">
            <span></span>
            <AppIcon name="link" :size="15" />
            <span></span>
          </div>
          <div class="document-chip is-en">
            <span class="file-tile en"><AppIcon name="file" :size="16" /></span>
            <div>
              <strong>Product Guide</strong>
              <span>en-US · {{ enCount }} 个标题</span>
            </div>
          </div>
        </div>

        <div class="intro-status">
          <span class="status-label"><i></i>本地已保存</span>
          <span>本地修订 {{ state.revision }}</span>
        </div>
      </section>

      <MetricStrip
        :stats="stats"
        :scope-summary="lastScope.summary"
        :scope-reason="lastScope.reason"
      />

      <div class="desk-layout">
        <AlignmentBoard
          :groups="groupViews"
          :selected-group-id="state.selectedGroupId"
          :selected-heading-id="selectedHeadingId"
          :merge-selection="selectedGroupForMerge"
          :pulse-group-id="pulseGroupId"
          :zh-count="zhCount"
          :en-count="enCount"
          :zh-file="state.docs.zh.fileName"
          :en-file="state.docs.en.fileName"
          @select-group="selectGroup"
          @select-heading="selectHeading"
          @toggle-merge="toggleGroupForMerge"
          @clear-merge="clearMergeSelection"
          @merge="mergeSelectedGroups"
          @split-heading="splitHeading"
        />
        <InspectorPanel
          :group="selectedGroup"
          :heading="selectedHeading"
          :selected-heading-id="selectedHeadingId"
          @update-heading="handleUpdate"
          @split-heading="splitHeading"
          @select-heading="selectHeading"
          @confirm-group="confirmGroup"
          @toggle-lock="toggleGroupLock"
        />
      </div>

      <footer class="workspace-footer">
        <span>PARALLEL DOCS · LOCAL-FIRST EDITOR</span>
        <span>所有数据仅存储于浏览器 · 不连接外部服务</span>
      </footer>
    </main>

    <ToastNotice :toast="toast" />
  </div>
</template>
