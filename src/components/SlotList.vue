<script setup lang="ts">
import type { Chapter, TemplateSlot } from '../lib/types'
import type { Assignments } from '../lib/merge'

const props = defineProps<{
  slots: TemplateSlot[]
  assignments: Assignments
  chapters: Chapter[]
}>()

const emit = defineEmits<{
  move: [slotId: string, direction: -1 | 1]
  assign: [slotId: string, chapterId: string | null]
}>()

function chapterOf(slotId: string): Chapter | undefined {
  const id = props.assignments[slotId]
  return props.chapters.find((c) => c.id === id)
}

function available(slotId: string): Chapter[] {
  const assigned = new Set(
    Object.entries(props.assignments)
      .filter(([k]) => k !== slotId)
      .map(([, v]) => v),
  )
  return props.chapters.filter((c) => !assigned.has(c.id))
}

function onAssign(slotId: string, event: Event) {
  const value = (event.target as HTMLSelectElement).value
  emit('assign', slotId, value || null)
}
</script>

<template>
  <div class="panel">
    <h2>章节顺序与匹配（{{ slots.length }} 个槽位）</h2>
    <p v-if="slots.length === 0" class="hint">请先导入模板文件。</p>
    <div v-for="(slot, i) in slots" :key="slot.id" class="slot-row">
      <div class="slot-order">
        <button :disabled="i === 0" title="上移" @click="emit('move', slot.id, -1)">↑</button>
        <button :disabled="i === slots.length - 1" title="下移" @click="emit('move', slot.id, 1)">↓</button>
      </div>
      <div class="slot-info">
        <div class="slot-title">
          <span class="slot-index">{{ i + 1 }}.</span>
          {{ slot.title }}
          <span v-if="slot.required" class="badge required">必填</span>
          <span v-else class="badge">可选</span>
          <span v-if="slot.maxWords" class="badge">≤{{ slot.maxWords }}字</span>
        </div>
        <div class="slot-assign">
          <select :value="assignments[slot.id] ?? ''" @change="onAssign(slot.id, $event)">
            <option value="">（未匹配章节）</option>
            <option v-for="c in available(slot.id)" :key="c.id" :value="c.id">
              {{ c.title }}（{{ c.fileName }}）
            </option>
          </select>
          <span v-if="chapterOf(slot.id)" class="hint">
            {{ chapterOf(slot.id)!.wordCount }} 字
          </span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.slot-row {
  display: flex;
  gap: 8px;
  padding: 8px 0;
  border-bottom: 1px dashed var(--border);
}
.slot-row:last-child {
  border-bottom: none;
}
.slot-order {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.slot-order button {
  padding: 0 8px;
  line-height: 1.4;
}
.slot-info {
  flex: 1;
  min-width: 0;
}
.slot-title {
  font-weight: 600;
  margin-bottom: 4px;
}
.slot-index {
  color: var(--muted);
  font-weight: 400;
}
.badge {
  font-size: 11px;
  font-weight: 400;
  color: var(--muted);
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 0 4px;
  margin-left: 4px;
}
.badge.required {
  color: var(--error);
  border-color: var(--error);
}
.slot-assign {
  display: flex;
  align-items: center;
  gap: 8px;
}
</style>
