<script setup lang="ts">
import { ref } from 'vue'
import { useStore } from '../store/useStore'
import { uid } from '../core/ruleEngine'
import type { Plan } from '../core/types'

const emit = defineEmits<{
  preview: [plan: Plan]
}>()

const { state, plans } = useStore()
const newName = ref('')
const palette = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#ef4444']

function addCategory() {
  const name = newName.value.trim()
  if (!name) {
    return
  }
  state.categories.push({
    id: uid('cat'),
    name,
    color: palette[state.categories.length % palette.length]
  })
  newName.value = ''
}

function referencingRules(categoryId: string) {
  return state.rules.filter((rule) => rule.categoryId === categoryId)
}

function askDelete(categoryId: string) {
  emit('preview', plans.deleteCategory(categoryId))
}

function assignmentCount(categoryId: string) {
  return state.assignments.filter((item) => item.categoryId === categoryId).length
}
</script>

<template>
  <div class="stack">
    <div class="toolbar">
      <input v-model="newName" placeholder="新分类名称" @keyup.enter="addCategory" />
      <button class="primary" :disabled="!newName.trim()" @click="addCategory">新增分类</button>
    </div>

    <table>
      <thead>
        <tr>
          <th>分类</th>
          <th>当前记录数</th>
          <th>排除项数</th>
          <th>引用规则</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="category in state.categories" :key="category.id">
          <td>
            <span class="chip" :style="{ background: category.color }">{{ category.name }}</span>
          </td>
          <td>{{ assignmentCount(category.id) }}</td>
          <td>{{ state.exclusions.filter((item) => item.categoryId === category.id).length }}</td>
          <td>
            <span v-if="referencingRules(category.id).length" class="muted">
              {{ referencingRules(category.id).map((rule) => rule.name).join('；') }}
            </span>
            <span v-else class="muted">无</span>
          </td>
          <td>
            <button class="danger" @click="askDelete(category.id)">删除并清理关联数据</button>
          </td>
        </tr>
      </tbody>
    </table>
    <p class="muted">
      删除分类会在一个批次内移除该分类的全部归类、排除项与相关冲突，可整体撤销。
      若仍有规则指向该分类，请先删除或改配这些规则。
    </p>
  </div>
</template>
