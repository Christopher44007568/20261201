<script setup lang="ts">
import { computed, ref } from 'vue'
import { useStore } from '../store/useStore'
import { useLookups } from '../composables/useLookups'
import { matchedRecordIds, uid } from '../core/ruleEngine'
import type { Plan, RuleCondition, RuleField, RuleOperator } from '../core/types'

const emit = defineEmits<{
  preview: [plan: Plan]
}>()

const { state, plans } = useStore()
const { categoryName } = useLookups()

const editingId = ref<string | null>(null)
const draftName = ref('')
const draftCategoryId = ref('')
const draftConditions = ref<RuleCondition[]>([{ field: 'title', operator: 'contains', value: '' }])

const fieldLabels: Record<RuleField, string> = {
  title: '标题',
  source: '来源',
  region: '地区',
  tags: '标签',
  amount: '金额'
}

const operatorLabels: Record<RuleOperator, string> = {
  contains: '包含',
  not_contains: '不包含',
  equals: '等于',
  in: '属于（多个值用逗号分隔）',
  gt: '大于（数值）',
  lt: '小于（数值）'
}

const hitCount = computed(() => {
  const map = new Map<string, number>()
  for (const rule of state.rules) {
    map.set(rule.id, rule.enabled ? matchedRecordIds(state.records, rule).length : 0)
  }
  return map
})

function startCreate() {
  editingId.value = 'new'
  draftName.value = ''
  draftCategoryId.value = state.categories[0]?.id ?? ''
  draftConditions.value = [{ field: 'title', operator: 'contains', value: '' }]
}

function startEdit(ruleId: string) {
  const rule = state.rules.find((item) => item.id === ruleId)
  if (!rule) {
    return
  }
  editingId.value = ruleId
  draftName.value = rule.name
  draftCategoryId.value = rule.categoryId
  draftConditions.value = rule.conditions.map((condition) => ({ ...condition }))
}

function addCondition() {
  draftConditions.value.push({ field: 'title', operator: 'contains', value: '' })
}

function removeCondition(index: number) {
  draftConditions.value.splice(index, 1)
}

function saveRule() {
  if (!draftName.value.trim() || !draftCategoryId.value) {
    return
  }
  const validConditions = draftConditions.value.filter((condition) => condition.value.trim() !== '')
  if (validConditions.length === 0) {
    return
  }
  if (editingId.value === 'new') {
    state.rules.push({
      id: uid('rule'),
      name: draftName.value.trim(),
      categoryId: draftCategoryId.value,
      conditions: validConditions,
      enabled: true,
      createdAt: new Date().toISOString()
    })
  } else {
    const rule = state.rules.find((item) => item.id === editingId.value)
    if (rule) {
      rule.name = draftName.value.trim()
      rule.categoryId = draftCategoryId.value
      rule.conditions = validConditions
    }
  }
  editingId.value = null
}

function toggleRule(ruleId: string) {
  const rule = state.rules.find((item) => item.id === ruleId)
  if (rule) {
    rule.enabled = !rule.enabled
  }
}

function askDeleteRule(ruleId: string) {
  emit('preview', plans.deleteRule(ruleId))
}

function askRun(ruleId: string) {
  emit('preview', plans.ruleRun(ruleId))
}

function runAllEnabled() {
  const activePlans = state.rules
    .filter((item) => item.enabled)
    .map((rule) => plans.ruleRun(rule.id))
    .filter((plan) => plan.affectedRecordIds.length > 0)

  if (activePlans.length === 0) {
    return
  }

  const merged: Plan = {
    type: 'rule-run',
    label: `依次执行全部启用规则（合并 ${activePlans.length} 条规则的效果）`,
    effects: activePlans.flatMap((plan) => plan.effects),
    affectedRecordIds: [...new Set(activePlans.flatMap((plan) => plan.affectedRecordIds))],
    stats: {
      added: activePlans.reduce((sum, plan) => sum + plan.stats.added, 0),
      removed: activePlans.reduce((sum, plan) => sum + plan.stats.removed, 0),
      excluded: activePlans.reduce((sum, plan) => sum + plan.stats.excluded, 0),
      alreadyAssigned: activePlans.reduce((sum, plan) => sum + plan.stats.alreadyAssigned, 0),
      conflicts: activePlans.reduce((sum, plan) => sum + plan.stats.conflicts, 0),
      exclusionsAdded: activePlans.reduce((sum, plan) => sum + plan.stats.exclusionsAdded, 0),
      exclusionsRemoved: activePlans.reduce(
        (sum, plan) => sum + plan.stats.exclusionsRemoved,
        0
      ),
      resolved: activePlans.reduce((sum, plan) => sum + plan.stats.resolved, 0)
    }
  }
  emit('preview', merged)
}
</script>

<template>
  <div class="stack">
    <div class="toolbar">
      <button class="primary" @click="startCreate">新建规则</button>
      <button @click="runAllEnabled">依次执行全部启用规则</button>
      <span class="muted">多条件为“且”关系；规则只在点击执行时生效，编辑规则不会自动重跑。</span>
    </div>

    <table>
      <thead>
        <tr>
          <th>规则</th>
          <th>目标分类</th>
          <th>条件</th>
          <th>命中记录</th>
          <th>状态</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="rule in state.rules" :key="rule.id">
          <td>{{ rule.name }}</td>
          <td>{{ categoryName(rule.categoryId) }}</td>
          <td>
            <div v-for="(condition, index) in rule.conditions" :key="index" class="muted">
              {{ fieldLabels[condition.field] }} {{ operatorLabels[condition.operator] }}
              「{{ condition.value }}」
            </div>
          </td>
          <td>{{ hitCount.get(rule.id) ?? 0 }} 条</td>
          <td>
            <button class="ghost" @click="toggleRule(rule.id)">
              {{ rule.enabled ? '✅ 启用中' : '⏸ 已停用' }}
            </button>
          </td>
          <td>
            <div class="inline-actions">
              <button class="primary" :disabled="!rule.enabled" @click="askRun(rule.id)">执行</button>
              <button @click="startEdit(rule.id)">编辑</button>
              <button class="danger" @click="askDeleteRule(rule.id)">删除</button>
            </div>
          </td>
        </tr>
      </tbody>
    </table>

    <div v-if="editingId" class="modal-mask" @click.self="editingId = null">
      <div class="modal">
        <h2>{{ editingId === 'new' ? '新建规则' : '编辑规则' }}</h2>
        <div class="stack">
          <div class="grid-2">
            <div class="form-row">
              <label>规则名称</label>
              <input v-model="draftName" placeholder="例如：高优先级退款工单" />
            </div>
            <div class="form-row">
              <label>目标分类</label>
              <select v-model="draftCategoryId">
                <option v-for="category in state.categories" :key="category.id" :value="category.id">
                  {{ category.name }}
                </option>
              </select>
            </div>
          </div>

          <div v-for="(condition, index) in draftConditions" :key="index" class="grid-2">
            <div class="form-row">
              <label>字段</label>
              <select v-model="condition.field">
                <option v-for="(label, key) in fieldLabels" :key="key" :value="key">{{ label }}</option>
              </select>
            </div>
            <div class="form-row">
              <label>判断方式</label>
              <select v-model="condition.operator">
                <option v-for="(label, key) in operatorLabels" :key="key" :value="key">{{ label }}</option>
              </select>
            </div>
            <div class="form-row" style="grid-column: 1 / -1">
              <label>匹配值</label>
              <div style="display: flex; gap: 8px">
                <input v-model="condition.value" placeholder="输入匹配值" style="flex: 1" />
                <button
                  class="danger"
                  :disabled="draftConditions.length === 1"
                  @click="removeCondition(index)"
                >
                  删除条件
                </button>
              </div>
            </div>
          </div>
          <button @click="addCondition">+ 增加条件（且）</button>
        </div>
        <div class="modal-actions">
          <button @click="editingId = null">取消</button>
          <button
            class="primary"
            :disabled="!draftName.trim() || !draftCategoryId || draftConditions.every((c) => !c.value.trim())"
            @click="saveRule"
          >
            保存规则
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
