<script setup lang="ts">
import type { ConflictGroup, CanonicalKey, Resolution } from '../types'
import { CANONICAL_FIELDS, CANONICAL_LABELS } from '../types'

const props = defineProps<{ conflicts: ConflictGroup[] }>()
const emit = defineEmits<{
  (e: 'resolve', sampleId: string, resolution: Resolution): void
  (e: 'reset', sampleId: string): void
}>()

function isDiff(c: ConflictGroup, field: CanonicalKey): boolean {
  return c.diffs.some((d) => d.field === field)
}

function choose(c: ConflictGroup, kind: Resolution['kind']) {
  if (kind === 'manual') {
    emit('resolve', c.sampleId, {
      kind,
      manualValues: { ...c.records[0].values },
    })
  } else {
    emit('resolve', c.sampleId, { kind })
  }
}

function editManual(c: ConflictGroup, field: CanonicalKey, value: string) {
  const base = c.resolution?.manualValues ?? { ...c.records[0].values }
  emit('resolve', c.sampleId, {
    kind: 'manual',
    manualValues: { ...base, [field]: value },
  })
}

const kindLabel: Record<Resolution['kind'], string> = {
  'keep-left': '保留首条',
  'keep-right': '保留末条',
  manual: '手工改写',
  'new-version': '建立新版本',
}
void props
</script>

<template>
  <div>
    <div v-for="c in conflicts" :key="c.sampleId" class="conflict">
      <div class="c-head">
        <strong>样本号：{{ c.sampleId }}</strong>
        <span class="tag bad" v-if="!c.resolution">未消解</span>
        <span class="tag ok" v-else>已消解：{{ kindLabel[c.resolution.kind] }}</span>
        <button v-if="c.resolution" class="small" @click="emit('reset', c.sampleId)">
          撤销消解
        </button>
      </div>
      <table>
        <thead>
          <tr>
            <th>字段</th>
            <th v-for="(r, i) in c.records" :key="r.uid">
              记录 {{ i + 1 }}
              <div class="muted">{{ r.provenance.fileName }} · 第 {{ r.provenance.rowNumber }} 行</div>
            </th>
            <th v-if="c.resolution?.kind === 'manual'">手工值</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="f in CANONICAL_FIELDS" :key="f.key">
            <td :class="{ 'diff-cell': isDiff(c, f.key) }">
              {{ CANONICAL_LABELS[f.key] }}
              <span v-if="isDiff(c, f.key)" class="tag warn">差异</span>
            </td>
            <td
              v-for="r in c.records"
              :key="r.uid"
              :class="{ 'diff-cell': isDiff(c, f.key) }"
            >
              {{ r.values[f.key] || '（空）' }}
            </td>
            <td v-if="c.resolution?.kind === 'manual'">
              <input
                type="text"
                :value="c.resolution.manualValues?.[f.key] ?? ''"
                @input="editManual(c, f.key, ($event.target as HTMLInputElement).value)"
              />
            </td>
          </tr>
        </tbody>
      </table>
      <div class="row-actions" style="margin-top: 10px">
        <button class="small" @click="choose(c, 'keep-left')">保留首条</button>
        <button class="small" @click="choose(c, 'keep-right')">保留末条</button>
        <button class="small" @click="choose(c, 'manual')">手工改写</button>
        <button class="small" @click="choose(c, 'new-version')">建立新版本（全部保留）</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.conflict { border: 1px solid var(--border); border-radius: 8px; padding: 12px 16px; margin-bottom: 14px; }
.c-head { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
.c-head button { margin-left: auto; }
</style>
