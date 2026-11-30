<script setup lang="ts">
import { ref } from 'vue'
import { useStore } from './store/useStore'
import RecordsPanel from './components/RecordsPanel.vue'
import RulesPanel from './components/RulesPanel.vue'
import ConflictsPanel from './components/ConflictsPanel.vue'
import ExclusionsPanel from './components/ExclusionsPanel.vue'
import CategoriesPanel from './components/CategoriesPanel.vue'
import BatchesPanel from './components/BatchesPanel.vue'
import PlanConfirmModal from './components/PlanConfirmModal.vue'
import type { Plan } from './core/types'

const { commit, stats } = useStore()

const tabs = [
  { key: 'records', label: '记录与手工选区' },
  { key: 'rules', label: '规则库' },
  { key: 'conflicts', label: '冲突队列' },
  { key: 'exclusions', label: '排除项' },
  { key: 'categories', label: '分类管理' },
  { key: 'batches', label: '批次与撤销' }
] as const

type TabKey = (typeof tabs)[number]['key']
const activeTab = ref<TabKey>('records')
const pendingPlan = ref<Plan | null>(null)

function openPreview(plan: Plan) {
  pendingPlan.value = plan
}

function confirmPlan() {
  if (pendingPlan.value && pendingPlan.value.affectedRecordIds.length > 0) {
    commit(pendingPlan.value)
  }
  pendingPlan.value = null
}
</script>

<template>
  <header class="app-header">
    <h1>记录批量归类台</h1>
    <span class="offline-badge">纯本地运行 · 数据仅保存在浏览器 localStorage · 无后端 / 无模型 API / 无云存储</span>
  </header>

  <div class="stat-bar">
    <div class="stat-card">
      <div class="num">{{ stats.recordCount }}</div>
      <div class="label">记录总数</div>
    </div>
    <div class="stat-card">
      <div class="num">{{ stats.assignedCount }}</div>
      <div class="label">已归类记录</div>
    </div>
    <div class="stat-card">
      <div class="num" :style="{ color: stats.pendingConflictCount ? '#b45309' : undefined }">
        {{ stats.pendingConflictCount }}
      </div>
      <div class="label">待处理冲突</div>
    </div>
    <div class="stat-card">
      <div class="num">{{ stats.exclusionCount }}</div>
      <div class="label">排除项</div>
    </div>
    <div class="stat-card">
      <div class="num">{{ stats.openBatchCount }}</div>
      <div class="label">可撤销批次</div>
    </div>
  </div>

  <nav class="tabs">
    <button
      v-for="tab in tabs"
      :key="tab.key"
      class="tab"
      :class="{ active: activeTab === tab.key }"
      @click="activeTab = tab.key"
    >
      {{ tab.label }}
      <span v-if="tab.key === 'conflicts' && stats.pendingConflictCount" class="badge-conflict" style="margin-left: 6px">
        {{ stats.pendingConflictCount }}
      </span>
    </button>
  </nav>

  <main class="panel">
    <RecordsPanel v-if="activeTab === 'records'" @preview="openPreview" />
    <RulesPanel v-else-if="activeTab === 'rules'" @preview="openPreview" />
    <ConflictsPanel v-else-if="activeTab === 'conflicts'" @preview="openPreview" />
    <ExclusionsPanel v-else-if="activeTab === 'exclusions'" @preview="openPreview" />
    <CategoriesPanel v-else-if="activeTab === 'categories'" @preview="openPreview" />
    <BatchesPanel v-else />
  </main>

  <PlanConfirmModal
    v-if="pendingPlan"
    :plan="pendingPlan"
    @confirm="confirmPlan"
    @cancel="pendingPlan = null"
  />
</template>
