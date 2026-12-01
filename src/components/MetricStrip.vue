<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from './AppIcon.vue'

const props = defineProps<{
  stats: {
    matched: number
    review: number
    missing: number
    warningRefs: number
    brokenRefs: number
    autoNumbers: number
    manualNumbers: number
    duplicateGroups: number
    averageConfidence: number
    totalGroups: number
  }
  scopeSummary: string
  scopeReason: string
}>()

const ringStyle = computed(() => ({
  background: `conic-gradient(var(--teal) ${props.stats.averageConfidence * 3.6}deg, var(--line) 0deg)`,
}))
</script>

<template>
  <section class="metric-strip">
    <div class="confidence-block">
      <div class="confidence-ring" :style="ringStyle">
        <div>
          <strong>{{ stats.averageConfidence }}<small>%</small></strong>
        </div>
      </div>
      <div class="confidence-copy">
        <span>结构置信度</span>
        <small>按标题、编号与正文锚点计算</small>
      </div>
    </div>

    <div class="metric-item">
      <div class="metric-icon is-green"><AppIcon name="layers" :size="17" /></div>
      <div>
        <span>对齐标题组</span>
        <strong>{{ stats.totalGroups }}</strong>
      </div>
    </div>
    <div class="metric-item">
      <div class="metric-icon is-ink"><AppIcon name="check" :size="17" /></div>
      <div>
        <span>已对齐</span>
        <strong>{{ stats.matched }}</strong>
      </div>
    </div>
    <div class="metric-item">
      <div class="metric-icon is-amber"><AppIcon name="warning" :size="17" /></div>
      <div>
        <span>待复核 / 缺项</span>
        <strong>{{ stats.review }}<small> / {{ stats.missing }}</small></strong>
      </div>
    </div>
    <div class="metric-item">
      <div class="metric-icon is-red"><AppIcon name="unlink" :size="17" /></div>
      <div>
        <span>引用提示</span>
        <strong>{{ stats.warningRefs + stats.brokenRefs }}</strong>
      </div>
    </div>
    <div class="incremental-note">
      <span class="scope-live"><i></i>增量已更新</span>
      <span>{{ scopeReason }}</span>
      <small>{{ scopeSummary }}</small>
    </div>
  </section>
</template>
