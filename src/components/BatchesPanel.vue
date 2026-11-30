<script setup lang="ts">
import { ref } from 'vue'
import { useStore } from '../store/useStore'
import { useLookups } from '../composables/useLookups'

const { state, undoBatch, undoLatest, resetAll } = useStore()
const { recordTitle, categoryName } = useLookups()
const expanded = ref<Set<string>>(new Set())
const confirmingReset = ref(false)

const typeLabels: Record<string, string> = {
  'rule-run': '规则执行',
  'manual-assign': '手工归入',
  'manual-remove': '手工移除',
  exclude: '加入排除',
  unexclude: '解除排除',
  'conflict-resolve': '冲突处理',
  'delete-category': '删除分类',
  'delete-rule': '删除规则'
}

function toggleExpand(batchId: string) {
  if (expanded.value.has(batchId)) {
    expanded.value.delete(batchId)
  } else {
    expanded.value.add(batchId)
  }
  expanded.value = new Set(expanded.value)
}

function canUndoAt(index: number): boolean {
  return !state.batches.slice(0, index).some((batch) => !batch.undone)
}

function doReset() {
  resetAll()
  confirmingReset.value = false
}

const openCount = () => state.batches.filter((batch) => !batch.undone).length

const actionText: Record<string, string> = {
  'add-assignment': '加入分类',
  'remove-assignment': '移出分类',
  'add-exclusion': '加入排除项',
  'remove-exclusion': '解除排除项',
  'conflict-add': '登记冲突候选',
  'conflict-remove': '清理冲突',
  'conflict-resolve': '标记冲突已解决'
}
</script>

<template>
  <div class="stack">
    <div class="toolbar">
      <button class="primary" :disabled="!openCount()" @click="undoLatest()">
        撤销最新一批（剩余可撤销 {{ openCount() }} 批）
      </button>
      <button class="danger" @click="confirmingReset = true">重置全部演示数据</button>
      <span class="muted">
        撤销严格按“最新优先（LIFO）”进行；撤销只回滚本批次自己的效果，不会恢复此前已被其他批次移除的归类。
      </span>
    </div>

    <table v-if="state.batches.length">
      <thead>
        <tr>
          <th>批次</th>
          <th>类型</th>
          <th>受影响记录</th>
          <th>效果数</th>
          <th>时间</th>
          <th>状态 / 操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(batch, index) in state.batches" :key="batch.id" class="batch-row" :class="{ undone: batch.undone }">
          <td>
            <button class="ghost" @click="toggleExpand(batch.id)">
              {{ expanded.has(batch.id) ? '▾' : '▸' }} {{ batch.label }}
            </button>
          </td>
          <td>{{ typeLabels[batch.type] }}</td>
          <td>{{ batch.affectedCount }} 条</td>
          <td>{{ batch.effects.length }}</td>
          <td class="muted">{{ new Date(batch.createdAt).toLocaleString('zh-CN') }}</td>
          <td>
            <span v-if="batch.undone" class="badge-excluded">已撤销（保留审计痕迹）</span>
            <button
              v-else
              :disabled="!canUndoAt(index)"
              :title="canUndoAt(index) ? '撤销该批次' : '存在更新的未撤销批次，请先撤销更新的批次'"
              @click="undoBatch(batch.id)"
            >
              撤销此批
            </button>
          </td>
        </tr>
        <tr v-for="batch in state.batches" :key="batch.id + '-detail'" v-show="expanded.has(batch.id)">
          <td colspan="6" style="background: #f8fafc">
            <div v-for="(effect, effectIndex) in batch.effects" :key="effectIndex" class="muted" style="padding: 3px 0">
              · {{ recordTitle(effect.recordId) }}（{{ effect.recordId }}）— {{ actionText[effect.action] }}
              <template v-if="effect.categoryId">「{{ categoryName(effect.categoryId) }}」</template>
              <template v-if="effect.ruleId">，来源 {{ effect.origin === 'rule' ? '规则' : '手工' }}</template>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
    <div v-else class="empty">还没有任何归类批次，执行规则或手工归类后会出现在这里</div>

    <div v-if="confirmingReset" class="modal-mask" @click.self="confirmingReset = false">
      <div class="modal">
        <h2>重置全部演示数据？</h2>
        <p class="muted">
          这会清空所有归类、排除项、冲突与批次记录，并恢复内置的 12 条示例记录、4 个分类与 5 条规则。
          该操作不可撤销。
        </p>
        <div class="modal-actions">
          <button @click="confirmingReset = false">取消</button>
          <button class="danger" @click="doReset">
            确认重置
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
