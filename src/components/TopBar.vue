<script setup lang="ts">
import AppIcon from './AppIcon.vue'

defineProps<{
  canUndo: boolean
  canRedo: boolean
  revision: number
}>()

defineEmits<{
  undo: []
  redo: []
  export: []
  reset: []
}>()
</script>

<template>
  <header class="topbar">
    <div class="brand">
      <div class="brand-mark" aria-hidden="true">
        <span></span>
        <span></span>
      </div>
      <div class="brand-type">
        <strong>对位</strong>
        <em>PARALLEL</em>
      </div>
    </div>

    <div class="topbar-divider"></div>

    <div class="breadcrumbs">
      <span>文档中心</span>
      <AppIcon name="chevron-right" :size="13" />
      <span>产品使用指南</span>
      <span class="breadcrumb-muted">双语工作区</span>
    </div>

    <div class="topbar-actions">
      <span class="local-pill">
        <span class="local-dot"></span>
        仅本地运行
      </span>
      <span class="revision-label">修订 {{ revision }}</span>
      <div class="action-group">
        <button class="icon-button" :disabled="!canUndo" title="撤销" @click="$emit('undo')">
          <AppIcon name="undo" :size="17" />
        </button>
        <button class="icon-button" :disabled="!canRedo" title="重做" @click="$emit('redo')">
          <AppIcon name="redo" :size="17" />
        </button>
      </div>
      <button class="button button-secondary" title="恢复初始数据" @click="$emit('reset')">
        重置
      </button>
      <button class="button button-dark" @click="$emit('export')">
        <AppIcon name="download" :size="16" />
        导出报告
      </button>
      <button class="icon-button topbar-more" title="更多">
        <AppIcon name="more" :size="18" />
      </button>
    </div>
  </header>
</template>
