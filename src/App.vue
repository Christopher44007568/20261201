<script setup lang="ts">
import { computed, ref } from 'vue'
import DropZone from './components/DropZone.vue'
import MappingPanel from './components/MappingPanel.vue'
import ConflictList from './components/ConflictList.vue'
import ResultTable from './components/ResultTable.vue'
import { parseCsv, toCsv } from './csv'
import { guessMapping } from './guess'
import { canonicalize, findConflicts, buildMergedRows } from './merge'
import type { BatchFile, Resolution } from './types'
import { CANONICAL_FIELDS } from './types'

const batches = ref<BatchFile[]>([])
const conflicts = ref<ReturnType<typeof findConflicts>['conflicts']>([])
const merged = ref<ReturnType<typeof buildMergedRows> | null>(null)
const errorMsg = ref('')

let seq = 0

async function addFiles(files: File[]) {
  errorMsg.value = ''
  for (const file of files) {
    const text = await file.text()
    addBatch(file.name, text)
  }
}

function addBatch(name: string, text: string) {
  const parsed = parseCsv(text)
  if (parsed.length < 2) {
    errorMsg.value = `文件 ${name} 没有有效数据行`
    return
  }
  const headers = parsed[0].map((h) => h.trim())
  batches.value.push({
    id: `b${++seq}`,
    name,
    headers,
    rows: parsed.slice(1),
    mapping: guessMapping(headers),
    mappingDone: false,
  })
  merged.value = null
}

async function loadSamples() {
  errorMsg.value = ''
  const names = ['batch-a.csv', 'batch-b.csv', 'batch-c.csv']
  for (const n of names) {
    if (batches.value.some((b) => b.name === n)) continue
    const res = await fetch(`${import.meta.env.BASE_URL}samples/${n}`)
    if (!res.ok) {
      errorMsg.value = `样例 ${n} 加载失败`
      continue
    }
    addBatch(n, await res.text())
  }
}

function updateBatch(updated: BatchFile) {
  const i = batches.value.findIndex((b) => b.id === updated.id)
  if (i >= 0) batches.value.splice(i, 1, updated)
  merged.value = null
}

function removeBatch(id: string) {
  batches.value = batches.value.filter((b) => b.id !== id)
  merged.value = null
  conflicts.value = []
}

const allMapped = computed(
  () => batches.value.length > 0 && batches.value.every((b) => b.mappingDone),
)

function runMerge() {
  const records = canonicalize(batches.value)
  const { conflicts: found } = findConflicts(records)
  conflicts.value = found
  rebuildMerged()
}

function rebuildMerged() {
  const records = canonicalize(batches.value)
  const { unique } = findConflicts(records)
  merged.value = buildMergedRows(unique, conflicts.value)
}

function onResolve(sampleId: string, resolution: Resolution) {
  const c = conflicts.value.find((x) => x.sampleId === sampleId)
  if (c) c.resolution = resolution
  rebuildMerged()
}

function onReset(sampleId: string) {
  const c = conflicts.value.find((x) => x.sampleId === sampleId)
  if (c) c.resolution = null
  rebuildMerged()
}

const unresolvedCount = computed(() => merged.value?.unresolved.length ?? 0)
const canExport = computed(
  () => merged.value !== null && merged.value.unresolved.length === 0,
)

function exportCsv() {
  if (!merged.value || merged.value.unresolved.length > 0) return
  const headers = [
    ...CANONICAL_FIELDS.map((f) => f.label),
    '版本',
    '消解方式',
    '来源文件',
    '原始行号',
  ]
  const rows = merged.value.rows.map((r) => [
    ...CANONICAL_FIELDS.map((f) => r.values[f.key]),
    `v${r.version}`,
    r.resolvedBy,
    r.sources.map((s) => s.fileName).join('；'),
    r.sources.map((s) => `${s.fileName}#${s.rowNumber}`).join('；'),
  ])
  const blob = new Blob(['﻿' + toCsv(headers, rows)], {
    type: 'text/csv;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'merged-registry.csv'
  a.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <h1>实验室样本登记簿归并器</h1>
  <p class="subtitle">
    纯浏览器本地运行：不连接后端、不上传数据。拖入各批次 CSV，配置字段映射后归并。
  </p>

  <div class="panel">
    <h2>1. 导入批次文件</h2>
    <DropZone @files="addFiles" />
    <div class="row-actions" style="margin-top: 10px">
      <button class="small" @click="loadSamples">载入内置三套样例</button>
      <span v-if="errorMsg" class="tag bad">{{ errorMsg }}</span>
    </div>
  </div>

  <div class="panel" v-if="batches.length">
    <h2>2. 配置字段映射</h2>
    <MappingPanel
      v-for="b in batches"
      :key="b.id"
      :batch="b"
      @update="updateBatch"
      @remove="removeBatch"
    />
    <div class="row-actions">
      <button class="primary" :disabled="!allMapped" @click="runMerge">
        开始归并
      </button>
      <span v-if="!allMapped" class="muted">请先为每个批次完成全部四个字段的映射</span>
    </div>
  </div>

  <div class="panel" v-if="merged">
    <h2>
      3. 冲突消解
      <span class="tag bad" v-if="unresolvedCount > 0">{{ unresolvedCount }} 组未消解</span>
      <span class="tag ok" v-else>全部冲突已消解</span>
    </h2>
    <p v-if="conflicts.length === 0" class="muted">未发现存在分歧的重复样本。</p>
    <ConflictList :conflicts="conflicts" @resolve="onResolve" @reset="onReset" />
    <p v-if="unresolvedCount > 0" class="muted">
      未消解的冲突不会进入归并结果，也不会被静默覆盖；请逐组选择处理方式。
    </p>
  </div>

  <div class="panel" v-if="merged">
    <h2>4. 归并结果（{{ merged.rows.length }} 条）</h2>
    <ResultTable :rows="merged.rows" />
    <div class="row-actions" style="margin-top: 12px">
      <button class="primary" :disabled="!canExport" @click="exportCsv">
        导出归并 CSV
      </button>
      <span v-if="!canExport" class="muted">存在未消解冲突，导出已禁用</span>
    </div>
  </div>
</template>
