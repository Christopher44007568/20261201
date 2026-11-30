<script setup lang="ts">
import { computed, ref } from 'vue'
import { confirmGroups, previewMerge, state, type MergeImpact } from '../lib/store'
import type { CandidateKind } from '../lib/types'

const emit = defineEmits<{ confirmed: [] }>()

const filter = ref<CandidateKind | 'all'>('all')
const selected = ref<Set<string>>(new Set())
const impact = ref<MergeImpact | null>(null)
const page = ref(0)
const PAGE_SIZE = 50

const KIND_LABELS: Record<CandidateKind, string> = {
  'valid-variant': '有效变体',
  'true-duplicate': '真正重复',
  'false-positive': '误报',
}

const filtered = computed(() =>
  filter.value === 'all' ? state.groups : state.groups.filter((g) => g.kind === filter.value),
)
const paged = computed(() => filtered.value.slice(page.value * PAGE_SIZE, (page.value + 1) * PAGE_SIZE))
const pageCount = computed(() => Math.ceil(filtered.value.length / PAGE_SIZE))

function toggle(id: string) {
  if (selected.value.has(id)) selected.value.delete(id)
  else selected.value.add(id)
}

function selectPage() {
  for (const g of paged.value) {
    if (g.kind !== 'false-positive') selected.value.add(g.id)
  }
}

function showImpact(groupId: string) {
  const g = state.groups.find((x) => x.id === groupId)
  impact.value = g ? previewMerge(g) : null
}

function confirmSelected() {
  const ids = [...selected.value]
  const tx = confirmGroups(ids)
  selected.value = new Set()
  impact.value = null
  if (tx) emit('confirmed')
}

function kindTag(kind: CandidateKind) {
  return kind === 'valid-variant' ? 'ok' : kind === 'true-duplicate' ? 'warn' : 'bad'
}
</script>

<template>
  <div class="panel">
    <h2>候选合并组（{{ filtered.length }}）</h2>
    <div class="row" style="margin-bottom: 8px">
      <select v-model="filter" @change="page = 0">
        <option value="all">全部</option>
        <option value="valid-variant">有效变体</option>
        <option value="true-duplicate">真正重复</option>
        <option value="false-positive">误报（不可合并）</option>
      </select>
      <button class="ghost" @click="selectPage">选中本页可合并项</button>
      <button :disabled="selected.size === 0" @click="confirmSelected">
        事务确认 {{ selected.size }} 组
      </button>
      <span class="muted">第 {{ page + 1 }} / {{ Math.max(1, pageCount) }} 页</span>
      <button class="ghost" :disabled="page === 0" @click="page--">上一页</button>
      <button class="ghost" :disabled="page >= pageCount - 1" @click="page++">下一页</button>
    </div>
    <div class="scroll">
      <table>
        <thead>
          <tr>
            <th></th><th>规范键</th><th>类型</th><th>变体成因</th><th>成员数</th><th>冲突</th><th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="g in paged" :key="g.id">
            <td>
              <input
                type="checkbox"
                :disabled="g.kind === 'false-positive'"
                :checked="selected.has(g.id)"
                @change="toggle(g.id)"
              />
            </td>
            <td class="mono">{{ g.canonicalKey }}</td>
            <td><span class="tag" :class="kindTag(g.kind)">{{ KIND_LABELS[g.kind] }}</span></td>
            <td>
              <span v-for="k in g.variantKinds" :key="k" class="tag info">{{ k }}</span>
            </td>
            <td>{{ g.memberUids.length }}</td>
            <td class="muted">{{ g.conflicts.map((c) => c.field).join(', ') || '—' }}</td>
            <td><button class="ghost" @click="showImpact(g.id)">影响预览</button></td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="impact" style="margin-top: 12px; background: var(--panel-2); border-radius: 8px; padding: 10px 12px">
      <h2>合并影响预览 · <span class="mono">{{ impact.group.canonicalKey }}</span></h2>
      <div class="muted" style="margin-bottom: 6px">
        将改写 {{ impact.rewrites.length }} 行；触及业务字段：
        {{ impact.affectedFields.join(', ') || '无' }}；
        <span v-if="impact.blockedPublished.length" style="color: var(--warn)">
          {{ impact.blockedPublished.length }} 行已发布，受保护不会被改写
        </span>
        <span v-else>无已发布行受阻</span>
      </div>
      <div class="scroll" style="max-height: 160px">
        <table>
          <tbody>
            <tr v-for="rw in impact.rewrites" :key="rw.uid">
              <td class="muted">{{ rw.batchId }}#{{ rw.rowIndex }}</td>
              <td class="mono diff-from">{{ rw.from }}</td>
              <td>→</td>
              <td class="mono diff-to">{{ rw.to }}</td>
            </tr>
            <tr v-for="b in impact.blockedPublished" :key="'p' + b.uid">
              <td class="muted">{{ b.batchId }}#{{ b.rowIndex }}</td>
              <td class="mono">{{ b.id }}</td>
              <td colspan="2" style="color: var(--warn)">已发布，保持原值</td>
            </tr>
          </tbody>
        </table>
      </div>
      <button class="ghost" style="margin-top: 8px" @click="impact = null">关闭预览</button>
    </div>
  </div>
</template>
