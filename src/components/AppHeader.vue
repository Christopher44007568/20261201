<script setup lang="ts">
import {
  Download,
  HardDrive,
  Redo2,
  RotateCcw,
  Undo2,
  Upload,
} from "lucide-vue-next";

defineProps<{
  undoCount: number;
  redoCount: number;
  documentTitle: string;
  updatedLabel: string;
}>();

const emit = defineEmits<{
  import: [];
  export: [];
  undo: [];
  redo: [];
  reset: [];
}>();
</script>

<template>
  <header class="app-header">
    <div class="brand-block" aria-label="校阅">
      <div class="brand-mark">校</div>
      <div class="brand-copy">
        <strong>校阅</strong>
        <span>REVIEW SYNTHESIS</span>
      </div>
    </div>

    <div class="header-divider" />

    <div class="workspace-title">
      <div class="workspace-breadcrumb">
        <span>城市空间实验室</span>
        <span class="crumb-slash">/</span>
        <span>2026 冬季评审</span>
      </div>
      <div class="workspace-name">{{ documentTitle }}</div>
    </div>

    <div class="header-spacer" />

    <div class="local-state">
      <HardDrive :size="14" />
      <span>仅本地保存</span>
      <i />
      <span>{{ updatedLabel }}</span>
    </div>

    <div class="history-actions">
      <button
        class="icon-button"
        type="button"
        :disabled="undoCount === 0"
        :title="undoCount ? `撤销最近操作（${undoCount}）` : '暂无可撤销操作'"
        @click="emit('undo')"
      >
        <Undo2 :size="17" />
      </button>
      <button
        class="icon-button"
        type="button"
        :disabled="redoCount === 0"
        title="重做"
        @click="emit('redo')"
      >
        <Redo2 :size="17" />
      </button>
    </div>

    <button class="button button-ghost header-reset" type="button" @click="emit('reset')">
      <RotateCcw :size="15" />
      重置演示
    </button>
    <button class="button button-ghost" type="button" @click="emit('import')">
      <Upload :size="16" />
      导入意见
    </button>
    <button class="button button-primary" type="button" @click="emit('export')">
      <Download :size="16" />
      导出汇总
    </button>

    <div class="user-avatar" title="陈默 · 责任编辑">默</div>
  </header>
</template>
