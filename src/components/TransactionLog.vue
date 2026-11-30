<script setup lang="ts">
import { state, undoTransaction } from '../lib/store'
</script>

<template>
  <div class="panel">
    <h2>事务日志（{{ state.transactions.length }}）</h2>
    <div v-if="state.transactions.length === 0" class="muted">尚无确认事务</div>
    <div class="scroll" v-else>
      <table>
        <thead>
          <tr>
            <th>事务</th><th>规则版本</th><th>合并组</th><th>改写行</th>
            <th>发布保护跳过</th><th>状态</th><th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="tx in [...state.transactions].reverse()" :key="tx.id">
            <td class="mono">{{ tx.id }}</td>
            <td class="mono">{{ tx.ruleVersionId }}</td>
            <td>{{ tx.decisions.length }}</td>
            <td>{{ tx.rewrites.length }}</td>
            <td>
              <span v-if="tx.skippedPublished.length" style="color: var(--warn)">
                {{ tx.skippedPublished.length }} 行
              </span>
              <span v-else>0</span>
            </td>
            <td>
              <span v-if="tx.undone" class="tag bad">已撤销</span>
              <span v-else class="tag ok">已提交</span>
            </td>
            <td>
              <button class="danger" :disabled="tx.undone" @click="undoTransaction(tx.id)">
                整批撤销
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="muted" style="margin-top: 6px">
      撤销会恢复事务内全部改写；所有来源行（原始编号与业务字段）始终保留，不会被删除。
    </div>
  </div>
</template>
