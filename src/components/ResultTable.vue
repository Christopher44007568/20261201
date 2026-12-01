<script setup lang="ts">
import type { MergedRow } from '../types'
import { CANONICAL_FIELDS } from '../types'

defineProps<{ rows: MergedRow[] }>()

const resolvedLabel: Record<MergedRow['resolvedBy'], string> = {
  unique: '无冲突',
  'keep-left': '保留首条',
  'keep-right': '保留末条',
  manual: '手工改写',
  'new-version': '多版本',
}

function sourceText(row: MergedRow): string {
  return row.sources.map((s) => `${s.fileName}#${s.rowNumber}`).join('；')
}
</script>

<template>
  <table>
    <thead>
      <tr>
        <th v-for="f in CANONICAL_FIELDS" :key="f.key">{{ f.label }}</th>
        <th>版本</th>
        <th>消解方式</th>
        <th>来源（文件#行号）</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="(row, i) in rows" :key="i">
        <td v-for="f in CANONICAL_FIELDS" :key="f.key">{{ row.values[f.key] }}</td>
        <td>v{{ row.version }}</td>
        <td>
          <span class="tag" :class="row.resolvedBy === 'unique' ? '' : 'ok'">
            {{ resolvedLabel[row.resolvedBy] }}
          </span>
        </td>
        <td class="muted">{{ sourceText(row) }}</td>
      </tr>
    </tbody>
  </table>
</template>
