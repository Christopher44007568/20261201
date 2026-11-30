<script setup lang="ts">
import { computed, ref } from 'vue'
import { useStore } from '../store/useStore'
import { useLookups } from '../composables/useLookups'
import type { Plan } from '../core/types'

const emit = defineEmits<{
  preview: [plan: Plan]
}>()

const { state, plans } = useStore()
const { categoryName, categoryColor } = useLookups()

const selectedIds = ref<Set<string>>(new Set())
const keyword = ref('')
const filterCategory = ref('all')
const targetCategory = ref('')
const excludeCategory = ref('')
const excludeReason = ref('')

const conflictRecordIds = computed(
  () =>
    new Set(
      state.conflicts
        .filter((conflict) => conflict.status === 'pending')
        .map((conflict) => conflict.recordId)
    )
)

const excludedMap = computed(() => {
  const map = new Map<string, string[]>()
  for (const exclusion of state.exclusions) {
    const list = map.get(exclusion.recordId) ?? []
    list.push(exclusion.categoryId)
    map.set(exclusion.recordId, list)
  }
  return map
})

const filteredRecords = computed(() => {
  const word = keyword.value.trim().toLowerCase()
  return state.records.filter((record) => {
    if (word && !`${record.title} ${record.id} ${record.tags.join(' ')}`.toLowerCase().includes(word)) {
      return false
    }
    if (filterCategory.value === 'uncategorized') {
      return !state.assignments.some((item) => item.recordId === record.id)
    }
    if (filterCategory.value === 'conflict') {
      return conflictRecordIds.value.has(record.id)
    }
    if (filterCategory.value !== 'all') {
      return state.assignments.some(
        (item) => item.recordId === record.id && item.categoryId === filterCategory.value
      )
    }
    return true
  })
})

const visibleIds = computed(() => filteredRecords.value.map((record) => record.id))
const allVisibleSelected = computed(
  () => visibleIds.value.length > 0 && visibleIds.value.every((id) => selectedIds.value.has(id))
)

function toggleAll() {
  if (allVisibleSelected.value) {
    for (const id of visibleIds.value) {
      selectedIds.value.delete(id)
    }
  } else {
    for (const id of visibleIds.value) {
      selectedIds.value.add(id)
    }
  }
  selectedIds.value = new Set(selectedIds.value)
}

function toggleOne(id: string) {
  if (selectedIds.value.has(id)) {
    selectedIds.value.delete(id)
  } else {
    selectedIds.value.add(id)
  }
  selectedIds.value = new Set(selectedIds.value)
}

function assignmentsOf(recordId: string) {
  return state.assignments.filter((item) => item.recordId === recordId)
}

function askManualAssign() {
  if (!targetCategory.value || selectedIds.value.size === 0) {
    return
  }
  emit('preview', plans.manualAssign([...selectedIds.value], targetCategory.value))
}

function askManualRemove(categoryId?: string) {
  if (selectedIds.value.size === 0) {
    return
  }
  emit('preview', plans.manualRemove([...selectedIds.value], categoryId))
}

function askExclude() {
  if (!excludeCategory.value || selectedIds.value.size === 0) {
    return
  }
  const pairs = [...selectedIds.value].map((recordId) => ({
    recordId,
    categoryId: excludeCategory.value,
    reason: excludeReason.value || '手工排除'
  }))
  emit('preview', plans.exclude(pairs))
  excludeReason.value = ''
}

function clearSelection() {
  selectedIds.value = new Set()
}
</script>

<template>
  <div class="stack">
    <div class="toolbar">
      <input v-model="keyword" placeholder="搜索标题 / 编号 / 标签" style="width: 240px" />
      <select v-model="filterCategory">
        <option value="all">全部记录</option>
        <option value="uncategorized">仅未归类</option>
        <option value="conflict">仅冲突记录</option>
        <option v-for="category in state.categories" :key="category.id" :value="category.id">
          {{ category.name }}
        </option>
      </select>
      <span class="muted">共 {{ filteredRecords.length }} 条，已选 {{ selectedIds.size }} 条</span>
      <button class="ghost" @click="clearSelection">清空选择</button>
    </div>

    <div class="toolbar">
      <select v-model="targetCategory">
        <option value="" disabled>选择目标分类…</option>
        <option v-for="category in state.categories" :key="category.id" :value="category.id">
          {{ category.name }}
        </option>
      </select>
      <button class="primary" :disabled="!selectedIds.size || !targetCategory" @click="askManualAssign">
        手工归入所选
      </button>
      <button :disabled="!selectedIds.size" @click="askManualRemove()">移出所选的全部归类</button>

      <select v-model="excludeCategory">
        <option value="" disabled>选择排除分类…</option>
        <option v-for="category in state.categories" :key="category.id" :value="category.id">
          {{ category.name }}
        </option>
      </select>
      <input v-model="excludeReason" placeholder="排除原因（可选）" style="width: 180px" />
      <button class="danger" :disabled="!selectedIds.size || !excludeCategory" @click="askExclude">
        加入排除项
      </button>
    </div>

    <table>
      <thead>
        <tr>
          <th style="width: 36px">
            <input type="checkbox" :checked="allVisibleSelected" @change="toggleAll" />
          </th>
          <th>记录</th>
          <th>来源 / 地区</th>
          <th>金额</th>
          <th>当前归类</th>
          <th>状态</th>
          <th>单条操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="record in filteredRecords" :key="record.id">
          <td>
            <input
              type="checkbox"
              :checked="selectedIds.has(record.id)"
              @change="toggleOne(record.id)"
            />
          </td>
          <td>
            <div>{{ record.title }}</div>
            <div class="muted">{{ record.id }} ·
              <span v-for="tag in record.tags" :key="tag" class="tag">{{ tag }}</span>
            </div>
          </td>
          <td>{{ record.source }} / {{ record.region }}</td>
          <td>¥{{ record.amount }}</td>
          <td>
            <div v-if="assignmentsOf(record.id).length" class="inline-actions">
              <span
                v-for="assignment in assignmentsOf(record.id)"
                :key="assignment.categoryId"
                class="chip"
                :class="assignment.origin"
                :style="{ background: categoryColor(assignment.categoryId) }"
              >
                {{ categoryName(assignment.categoryId) }} · {{ assignment.origin === 'rule' ? '规则' : '手工' }}
              </span>
            </div>
            <span v-else class="muted">未归类</span>
          </td>
          <td>
            <div v-if="conflictRecordIds.has(record.id)" class="badge-conflict">冲突待处理</div>
            <div
              v-for="categoryId in excludedMap.get(record.id) ?? []"
              :key="categoryId"
              class="badge-excluded"
              style="margin-top: 4px"
            >
              已排除：{{ categoryName(categoryId) }}
            </div>
          </td>
          <td>
            <div class="inline-actions">
              <select
                :value="''"
                @change="
                  emit(
                    'preview',
                    plans.manualAssign([record.id], ($event.target as HTMLSelectElement).value)
                  )
                "
              >
                <option value="" disabled>归入…</option>
                <option v-for="category in state.categories" :key="category.id" :value="category.id">
                  {{ category.name }}
                </option>
              </select>
              <button
                v-if="assignmentsOf(record.id).length"
                class="ghost"
                @click="emit('preview', plans.manualRemove([record.id]))"
              >
                移出
              </button>
            </div>
          </td>
        </tr>
        <tr v-if="!filteredRecords.length">
          <td colspan="7" class="empty">没有符合筛选条件的记录</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
