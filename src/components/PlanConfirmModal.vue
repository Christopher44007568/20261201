<script setup lang="ts">
import { computed } from 'vue'
import { useLookups } from '../composables/useLookups'
import type { Plan } from '../core/types'

const props = defineProps<{
  plan: Plan
}>()

const emit = defineEmits<{
  confirm: []
  cancel: []
}>()

const { recordTitle, categoryName } = useLookups()

const impactCells = computed(() => {
  const stats = props.plan.stats
  return [
    { key: 'added', label: '新增归类', value: stats.added },
    { key: 'removed', label: '移除归类', value: stats.removed },
    { key: 'conflicts', label: '进入冲突', value: stats.conflicts },
    { key: 'excluded', label: '排除项拦截', value: stats.excluded },
    { key: 'alreadyAssigned', label: '已在分类中', value: stats.alreadyAssigned },
    { key: 'exclusionsAdded', label: '新增排除', value: stats.exclusionsAdded },
    { key: 'exclusionsRemoved', label: '解除排除', value: stats.exclusionsRemoved },
    { key: 'resolved', label: '解决冲突', value: stats.resolved }
  ].filter((cell) => cell.value > 0)
})

const isEmpty = computed(() => props.plan.affectedRecordIds.length === 0)

const actionText: Record<string, string> = {
  'add-assignment': '加入',
  'remove-assignment': '移出',
  'add-exclusion': '加入排除项',
  'remove-exclusion': '解除排除',
  'conflict-add': '登记冲突候选',
  'conflict-remove': '清理冲突',
  'conflict-resolve': '标记已解决'
}
</script>

<template>
  <div class="modal-mask" @click.self="emit('cancel')">
    <div class="modal" role="dialog" aria-modal="true">
      <h2>{{ plan.label }}</h2>

      <div class="impact-banner">
        <div>
          本次操作受影响记录数：
          <span class="big">{{ plan.affectedRecordIds.length }}</span>
          条
        </div>
        <div v-if="isEmpty" class="muted" style="margin-top: 6px">
          没有任何记录会被改变，不会生成操作批次。
        </div>
        <div v-if="impactCells.length" class="impact-grid">
          <div v-for="cell in impactCells" :key="cell.key" class="impact-cell">
            <div class="n">{{ cell.value }}</div>
            <div class="t">{{ cell.label }}</div>
          </div>
        </div>
      </div>

      <div v-if="plan.affectedRecordIds.length" class="record-preview">
        <div v-for="effect in plan.effects" :key="effect.recordId + effect.action + (effect.categoryId ?? '')">
          <strong>{{ recordTitle(effect.recordId) }}</strong>
          <span class="muted">（{{ effect.recordId }}）</span>
          — {{ actionText[effect.action] }}
          <template v-if="effect.categoryId">「{{ categoryName(effect.categoryId) }}」</template>
          <template v-if="effect.reason && effect.action === 'add-exclusion'">
            ，原因：{{ effect.reason }}
          </template>
        </div>
      </div>

      <div class="modal-actions">
        <button @click="emit('cancel')">取消</button>
        <button class="primary" :disabled="isEmpty" @click="emit('confirm')">
          确认执行（{{ plan.affectedRecordIds.length }} 条）
        </button>
      </div>
    </div>
  </div>
</template>
