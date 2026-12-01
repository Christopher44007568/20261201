<script setup lang="ts">
import { computed } from 'vue'
import { useLibrary } from '../composables/useLibrary'

const { state, issueCount, duplicateCount } = useLibrary()

const severityGroups = computed(() => {
  const all = Object.values(state.issues).flat()
  const counts = new Map<string, number>()
  for (const item of all) counts.set(item.code, (counts.get(item.code) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1])
})

const labels: Record<string, string> = {
  MISSING_AUTHOR: '缺作者',
  MISSING_YEAR: '缺年份',
  MISSING_TITLE: '缺标题',
  MISSING_VOLUME: '缺卷号',
  MISSING_ISSUE: '缺期号',
  MISSING_DOI: '缺 DOI',
  MISSING_KEY: '缺引用键',
  DUPLICATE_KEY: '引用键冲突',
  INVALID_YEAR: '年份无效',
  INVALID_DOI: 'DOI 无效',
  INVALID_PAGES: '页码异常',
  UNCITED_KEY: '未被正文引用',
  CITATION_MISSING: '正文引用无书目',
  DUPLICATE_RECORD: '重复文献'
}
</script>

<template>
  <div>
    <div class="grid three" style="margin-bottom: 16px">
      <div class="stat">
        <div class="value">{{ state.entries.length }}</div>
        <div class="label">书目条目总数</div>
      </div>
      <div class="stat">
        <div class="value" :style="{ color: issueCount.errors ? 'var(--error)' : 'var(--success)' }">{{ issueCount.errors }}</div>
        <div class="label">错误</div>
      </div>
      <div class="stat">
        <div class="value" :style="{ color: issueCount.warnings ? 'var(--warning)' : 'var(--success)' }">{{ issueCount.warnings }}</div>
        <div class="label">警告</div>
      </div>
      <div class="stat">
        <div class="value" :style="{ color: duplicateCount ? 'var(--warning)' : 'var(--success)' }">{{ duplicateCount }}</div>
        <div class="label">重复文献组（合并显示）</div>
      </div>
      <div class="stat">
        <div class="value">{{ state.citationUnresolved.length }}</div>
        <div class="label">正文缺失书目键</div>
      </div>
      <div class="stat">
        <div class="value">{{ state.sources.length }}</div>
        <div class="label">本地来源文件</div>
      </div>
    </div>
    <div class="card">
      <h2>问题分布</h2>
      <div v-if="severityGroups.length === 0" class="empty-state">暂无问题，书目数据完整</div>
      <div v-else class="toolbar">
        <span v-for="[code, count] in severityGroups" :key="code" class="pill neutral">
          {{ labels[code] ?? code }} × {{ count }}
        </span>
      </div>
    </div>
  </div>
</template>
