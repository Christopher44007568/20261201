<script setup lang="ts">
import { ref } from 'vue'
import { importCsv, resetAll, state } from '../lib/store'
import { generateBatches } from '../lib/sampleData'

const emit = defineEmits<{ imported: [] }>()
const message = ref('')
const demoCount = ref(50000)
const demoBatches = ref(5)
const generating = ref(false)

async function onFiles(e: Event) {
  const files = (e.target as HTMLInputElement).files
  if (!files) return
  let total = 0
  for (const file of files) {
    const text = await file.text()
    const res = importCsv(file.name, text)
    if (res.error) {
      message.value = `${file.name}: ${res.error}`
    } else {
      total += res.added
    }
  }
  message.value = `已导入 ${total} 行`
  emit('imported')
}

async function loadDemo() {
  generating.value = true
  message.value = '正在生成演示数据…'
  await new Promise((r) => setTimeout(r, 20))
  resetAll()
  const batches = generateBatches(demoCount.value, demoBatches.value)
  let total = 0
  for (const b of batches) {
    total += importCsv(b.fileName, b.csv).added
  }
  generating.value = false
  message.value = `已生成并导入 ${total} 行（${batches.length} 个批次）`
  emit('imported')
}
</script>

<template>
  <div class="panel">
    <h2>数据导入（仅浏览器本地，不上传）</h2>
    <div class="row">
      <input type="file" multiple accept=".csv" @change="onFiles" />
      <span class="muted">或生成演示数据：</span>
      <input type="text" v-model.number="demoCount" style="width: 90px" />
      <span class="muted">行 /</span>
      <input type="text" v-model.number="demoBatches" style="width: 50px" />
      <span class="muted">批</span>
      <button class="ghost" :disabled="generating" @click="loadDemo">生成演示批次</button>
      <button class="ghost" @click="resetAll(); message = '已清空'">清空</button>
    </div>
    <div class="row" style="margin-top: 8px">
      <span class="muted">{{ message }}</span>
      <span v-for="b in state.batches" :key="b.batchId" class="tag info">
        {{ b.fileName }} · {{ b.rowCount }} 行
      </span>
    </div>
  </div>
</template>
