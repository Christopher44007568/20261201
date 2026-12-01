<script setup lang="ts">
import { ref } from 'vue'
import { useLibrary } from '../composables/useLibrary'
import type { SourceFormat } from '../lib/types'
import MappingWizard from './MappingWizard.vue'

const { state, importText, prepareTableImport, detectFormat, commitTableImport } = useLibrary()
const dragging = ref(false)
const message = ref('')
const manualName = ref('manual-import')
const manualText = ref('')
const manualFormat = ref<SourceFormat>('bibtex')
const fileInput = ref<HTMLInputElement | null>(null)

function readFiles(files: FileList | File[]) {
  const list = Array.from(files)
  list.forEach((file) => {
    const reader = new FileReader()
    reader.onload = () => {
      const text = String(reader.result ?? '')
      const format = detectFormat(file.name)
      if (format === 'table') {
        prepareTableImport(file.name, text)
      } else {
        const result = importText(file.name, text, format)
        message.value = `已导入 ${file.name}：${result.imported} 条`
      }
    }
    reader.readAsText(file)
  })
}

function onDrop(event: DragEvent) {
  dragging.value = false
  if (event.dataTransfer?.files) readFiles(event.dataTransfer.files)
}

function onPick(event: Event) {
  const target = event.target as HTMLInputElement
  if (target.files) readFiles(target.files)
  target.value = ''
}

function importManual() {
  if (!manualText.value.trim()) {
    message.value = '请先粘贴书目文本'
    return
  }
  if (manualFormat.value === 'table') {
    prepareTableImport(manualName.value, manualText.value)
  } else {
    const result = importText(manualName.value, manualText.value, manualFormat.value)
    message.value = `已导入 ${result.imported} 条记录`
  }
}

function loadSample(format: SourceFormat) {
  const path = format === 'bibtex' ? './samples/sample.bib' : format === 'ris' ? './samples/sample.ris' : './samples/sample.csv'
  fetch(path)
    .then((response) => response.text())
    .then((text) => {
      manualText.value = text
      manualFormat.value = format
      manualName.value = `sample.${format === 'table' ? 'csv' : format}`
    })
}
</script>

<template>
  <div class="grid two">
    <div class="card">
      <h2>导入本地书目文件</h2>
      <div
        class="drop-zone"
        :class="{ dragging }"
        @dragover.prevent="dragging = true"
        @dragleave.prevent="dragging = false"
        @drop.prevent="onDrop"
      >
        <p><strong>拖拽文件到此处</strong></p>
        <p class="muted small">支持 .bib / .bibtex、.ris / .nbib、.csv / .tsv / .txt 结构化书目表</p>
        <input ref="fileInput" type="file" accept=".bib,.bibtex,.ris,.nbib,.csv,.tsv,.txt" multiple hidden @change="onPick" />
        <button type="button" class="primary" @click="fileInput?.click()">选择文件</button>
      </div>
      <div v-if="message" class="pill info" style="margin-top: 12px">{{ message }}</div>
      <h3>示例数据</h3>
      <div class="toolbar">
        <button @click="loadSample('bibtex')">BibTeX 示例</button>
        <button @click="loadSample('ris')">RIS 示例</button>
        <button @click="loadSample('table')">CSV 书目表示例</button>
      </div>
    </div>

    <div class="card">
      <h2>粘贴文本导入</h2>
      <div class="field-row">
        <label for="manual-name">来源名称</label>
        <input id="manual-name" v-model="manualName" />
      </div>
      <div class="field-row">
        <label for="manual-format">格式</label>
        <select id="manual-format" v-model="manualFormat">
          <option value="bibtex">BibTeX</option>
          <option value="ris">RIS</option>
          <option value="table">结构化书目表（CSV/TSV）</option>
        </select>
      </div>
      <textarea v-model="manualText" rows="10" placeholder="在此粘贴 BibTeX、RIS 或带表头的书目表文本"></textarea>
      <div class="toolbar" style="margin-top: 10px">
        <button class="primary" @click="importManual">导入文本</button>
        <span class="muted small">所有读取均在浏览器内完成，不会上传任何内容</span>
      </div>
    </div>
  </div>

  <MappingWizard
    v-if="state.pendingTable"
    :table="state.pendingTable"
    :mappings="state.tableMappings"
    :key-template="state.keyTemplate"
    @update:mappings="state.tableMappings = $event"
    @update:keyTemplate="state.keyTemplate = $event"
    @confirm="commitTableImport"
    @cancel="state.pendingTable = null"
  />
</template>
