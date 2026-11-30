<script setup lang="ts">
import { onMounted } from 'vue'
import ImportPanel from './components/ImportPanel.vue'
import RulePanel from './components/RulePanel.vue'
import CandidateTable from './components/CandidateTable.vue'
import TransactionLog from './components/TransactionLog.vue'
import { runScan, state, stats } from './lib/store'

async function rescan() {
  await runScan()
}

onMounted(() => {
  // 初始无数据，等待导入
})
</script>

<template>
  <h1>样本编号纠错与版本迁移台</h1>
  <div class="grid-3">
    <div class="stat"><div class="num">{{ stats.totalRows }}</div><div class="lbl">来源行（全部保留）</div></div>
    <div class="stat"><div class="num">{{ stats.groupCount }}</div><div class="lbl">候选合并组</div></div>
    <div class="stat"><div class="num">{{ stats.publishedRows }}</div><div class="lbl">已发布行（受保护）</div></div>
    <div class="stat"><div class="num" style="color: var(--ok)">{{ stats.validVariants }}</div><div class="lbl">有效变体</div></div>
    <div class="stat"><div class="num" style="color: var(--warn)">{{ stats.trueDuplicates }}</div><div class="lbl">真正重复</div></div>
    <div class="stat"><div class="num" style="color: var(--bad)">{{ stats.falsePositives }}</div><div class="lbl">误报（字段冲突）</div></div>
  </div>
  <div style="height: 14px"></div>
  <ImportPanel @imported="rescan" />
  <RulePanel @rescan="rescan" />
  <CandidateTable v-if="state.groups.length || state.progress?.done" @confirmed="() => {}" />
  <TransactionLog />
</template>
