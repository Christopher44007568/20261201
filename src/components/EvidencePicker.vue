<script setup lang="ts">
import { computed, ref } from 'vue'
import { FileAudio, FileText, Paperclip, Search } from 'lucide-vue-next'
import type { Evidence, EvidenceKind } from '../lib/types'

const props = withDefaults(
  defineProps<{
    evidence: Evidence[]
    duplicateIds?: string[]
    emptyText?: string
  }>(),
  {
    duplicateIds: () => [],
    emptyText: '暂无证据可关联',
  },
)

const selected = defineModel<string[]>({ default: () => [] })
const query = ref('')

const kindLabels: Record<EvidenceKind, string> = {
  interview: '采访',
  record: '记录',
  attachment: '附件',
}

const icons: Record<EvidenceKind, typeof FileText> = {
  interview: FileAudio,
  record: FileText,
  attachment: Paperclip,
}

const filtered = computed(() => {
  const needle = query.value.trim().toLowerCase()
  if (!needle) return props.evidence
  return props.evidence.filter(
    (item) =>
      item.title.toLowerCase().includes(needle) ||
      item.citation.toLowerCase().includes(needle) ||
      item.source.toLowerCase().includes(needle),
  )
})

function toggle(id: string) {
  selected.value = selected.value.includes(id)
    ? selected.value.filter((item) => item !== id)
    : [...selected.value, id]
}
</script>

<template>
  <div class="evidence-picker">
    <label class="picker-search">
      <Search :size="16" />
      <input v-model="query" type="search" placeholder="搜索编号、标题或来源" />
    </label>
    <div class="picker-list">
      <button
        v-for="item in filtered"
        :key="item.id"
        class="picker-row"
        :class="{ picked: selected.includes(item.id) }"
        type="button"
        @click="toggle(item.id)"
      >
        <span class="picker-check" :class="{ on: selected.includes(item.id) }">
          <span v-if="selected.includes(item.id)">✓</span>
        </span>
        <span class="picker-icon">
          <component :is="icons[item.kind]" :size="16" />
        </span>
        <span class="picker-copy">
          <strong><em>{{ item.citation }}</em> {{ item.title }}</strong>
          <small>{{ item.source }} · {{ item.statedDate || '日期未识别' }}</small>
        </span>
        <span v-if="duplicateIds.includes(item.id)" class="mini-warning">重复</span>
        <span class="kind-chip">{{ kindLabels[item.kind] }}</span>
      </button>
      <p v-if="filtered.length === 0" class="picker-empty">{{ emptyText }}</p>
    </div>
    <div class="picker-summary">
      已选 <strong>{{ selected.length }}</strong> 条证据
      <span>关联关系将在保存后写入本地台账</span>
    </div>
  </div>
</template>
