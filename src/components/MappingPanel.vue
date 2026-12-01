<script setup lang="ts">
import type { BatchFile, CanonicalKey } from '../types'
import { CANONICAL_FIELDS } from '../types'

const props = defineProps<{ batch: BatchFile }>()
const emit = defineEmits<{
  (e: 'update', batch: BatchFile): void
  (e: 'remove', id: string): void
}>()

function setMapping(key: CanonicalKey, col: string) {
  const mapping = { ...props.batch.mapping, [key]: col === '' ? null : col }
  const mappingDone = CANONICAL_FIELDS.every((f) => mapping[f.key] !== null)
  emit('update', { ...props.batch, mapping, mappingDone })
}

const previewRows = props.batch.rows.slice(0, 3)
</script>

<template>
  <div class="mapping">
    <div class="head">
      <strong>{{ batch.name }}</strong>
      <span class="muted">{{ batch.rows.length }} 行数据 · {{ batch.headers.length }} 列</span>
      <span class="tag" :class="batch.mappingDone ? 'ok' : 'warn'">
        {{ batch.mappingDone ? '映射完成' : '待配置映射' }}
      </span>
      <button class="small" @click="emit('remove', batch.id)">移除</button>
    </div>
    <div class="map-grid">
      <div v-for="f in CANONICAL_FIELDS" :key="f.key" class="map-item">
        <label>{{ f.label }}</label>
        <select
          :value="batch.mapping[f.key] ?? ''"
          @change="setMapping(f.key, ($event.target as HTMLSelectElement).value)"
        >
          <option value="">（未映射）</option>
          <option v-for="h in batch.headers" :key="h" :value="h">{{ h }}</option>
        </select>
      </div>
    </div>
    <details>
      <summary class="muted">预览前 {{ previewRows.length }} 行</summary>
      <table>
        <thead>
          <tr><th>#</th><th v-for="h in batch.headers" :key="h">{{ h }}</th></tr>
        </thead>
        <tbody>
          <tr v-for="(row, i) in previewRows" :key="i">
            <td>{{ i + 1 }}</td>
            <td v-for="(cell, j) in row" :key="j">{{ cell }}</td>
          </tr>
        </tbody>
      </table>
    </details>
  </div>
</template>

<style scoped>
.mapping { border: 1px solid var(--border); border-radius: 8px; padding: 12px 16px; margin-bottom: 12px; }
.head { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
.head button { margin-left: auto; }
.map-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; margin-bottom: 10px; }
.map-item { display: flex; flex-direction: column; gap: 4px; font-size: 13px; }
details summary { cursor: pointer; }
</style>
