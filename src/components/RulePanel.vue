<script setup lang="ts">
import { computed } from 'vue'
import { RULE_VERSIONS, currentVersion, ruleConfig, state } from '../lib/store'
import type { NormalizerStep } from '../lib/types'

const emit = defineEmits<{ rescan: [] }>()

const STEP_LABELS: Record<NormalizerStep, string> = {
  alias: '前缀别名',
  case: '大小写',
  separator: '分隔符',
  pad: '补零位数',
}

const steps = computed(() => ruleConfig.stepOrder)

function move(idx: number, dir: -1 | 1) {
  const arr = ruleConfig.stepOrder
  const j = idx + dir
  if (j < 0 || j >= arr.length) return
  const [item] = arr.splice(idx, 1)
  arr.splice(j, 0, item)
}

function onVersionChange() {
  emit('rescan')
}
</script>

<template>
  <div class="panel">
    <h2>规则版本与优先级</h2>
    <div class="row">
      <label class="muted">规则版本</label>
      <select v-model="ruleConfig.versionId" @change="onVersionChange">
        <option v-for="v in RULE_VERSIONS" :key="v.id" :value="v.id">{{ v.label }}</option>
      </select>
      <span class="muted mono">
        case={{ currentVersion.caseMode }} sep="{{ currentVersion.separator }}"
        pad={{ currentVersion.padWidth }} aliases={{ Object.keys(currentVersion.prefixAliases).length }}
      </span>
    </div>
    <div class="row" style="margin-top: 10px">
      <span class="muted">归一化优先级（先应用的在前）：</span>
      <span v-for="(s, i) in steps" :key="s" class="tag info">
        {{ i + 1 }}. {{ STEP_LABELS[s] }}
        <a href="#" @click.prevent="move(i, -1)">◀</a>
        <a href="#" @click.prevent="move(i, 1)">▶</a>
      </span>
      <button :disabled="state.scanning || state.rows.length === 0" @click="emit('rescan')">
        {{ state.scanning ? '扫描中…' : '重新扫描' }}
      </button>
    </div>
    <div v-if="state.progress" style="margin-top: 8px">
      <div class="progress">
        <div :style="{ width: (state.progress.processed / Math.max(1, state.progress.total)) * 100 + '%' }"></div>
      </div>
      <span class="muted">
        {{ state.progress.processed }} / {{ state.progress.total }} 行 ·
        最长主线程分片 {{ state.progress.maxChunkMs.toFixed(1) }} ms（阈值 50ms）
      </span>
    </div>
  </div>
</template>
