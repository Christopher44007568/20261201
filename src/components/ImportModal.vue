<script setup lang="ts">
import { ref } from 'vue'
import {
  CheckCircle2,
  FileJson,
  FileSpreadsheet,
  FileText,
  LoaderCircle,
  ShieldCheck,
  UploadCloud,
} from 'lucide-vue-next'
import BaseModal from './BaseModal.vue'
import { parseLocalFiles } from '../lib/importer'
import type { EvidenceKind, ImportedEvidenceInput } from '../lib/types'

const emit = defineEmits<{
  close: []
  confirm: [items: ImportedEvidenceInput[]]
}>()

const inputRef = ref<HTMLInputElement | null>(null)
const files = ref<File[]>([])
const previews = ref<ImportedEvidenceInput[]>([])
const dragging = ref(false)
const parsing = ref(false)
const error = ref('')

const kindLabels: Record<EvidenceKind, string> = {
  interview: '采访纪要',
  record: '公开记录',
  attachment: '附件清单',
}

const acceptedExtensions = ['md', 'markdown', 'txt', 'json', 'csv']

async function consumeFiles(fileList: FileList | File[]) {
  error.value = ''
  const incoming = Array.from(fileList).filter((file) => {
    const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
    return acceptedExtensions.includes(extension)
  })
  if (incoming.length === 0) {
    error.value = '没有可读取的文件。请选择 .md、.txt、.json 或 .csv 文件。'
    return
  }
  files.value = incoming
  parsing.value = true
  try {
    const parsed = await parseLocalFiles(incoming)
    previews.value = parsed
    if (parsed.length === 0) {
      error.value = '文件中未识别到证据记录。请检查 CSV 表头或 JSON 结构。'
    }
  } catch {
    previews.value = []
    error.value = '解析失败。请检查文件格式后重试，原始文件不会被上传。'
  } finally {
    parsing.value = false
    if (inputRef.value) inputRef.value.value = ''
  }
}

function onDrop(event: DragEvent) {
  dragging.value = false
  if (event.dataTransfer?.files.length) consumeFiles(event.dataTransfer.files)
}

function confirmImport() {
  if (previews.value.length === 0) return
  emit('confirm', previews.value)
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
</script>

<template>
  <BaseModal
    title="导入本地材料"
    subtitle="IMPORT / LOCAL FILES"
    width="720px"
    @close="emit('close')"
  >
    <div
      class="dropzone"
      :class="{ dragging }"
      @dragover.prevent="dragging = true"
      @dragleave.prevent="dragging = false"
      @drop.prevent="onDrop"
      @click="inputRef?.click()"
    >
      <input
        ref="inputRef"
        class="sr-only"
        type="file"
        multiple
        accept=".md,.markdown,.txt,.json,.csv"
        @change="consumeFiles(($event.target as HTMLInputElement).files ?? [])"
      />
      <div class="dropzone-icon">
        <UploadCloud :size="28" />
      </div>
      <strong>{{ dragging ? '松开以读取文件' : '拖入材料，或点击选择文件' }}</strong>
      <p>支持采访纪要、公开记录摘要、附件清单 · MD / TXT / JSON / CSV</p>
      <div class="local-read-note">
        <ShieldCheck :size="15" />
        文件仅在此浏览器内读取，不会上传
      </div>
    </div>

    <div v-if="files.length" class="import-file-strip">
      <span v-for="file in files" :key="file.name" class="file-chip">
        <component
          :is="file.name.endsWith('.csv') ? FileSpreadsheet : file.name.endsWith('.json') ? FileJson : FileText"
          :size="15"
        />
        {{ file.name }}
        <small>{{ formatSize(file.size) }}</small>
      </span>
    </div>

    <div v-if="parsing" class="import-loading">
      <LoaderCircle :size="18" class="spin" />
      正在本地解析材料…
    </div>
    <p v-if="error" class="form-error">{{ error }}</p>

    <div v-if="previews.length" class="import-preview">
      <div class="preview-heading">
        <span><CheckCircle2 :size="16" />已识别 {{ previews.length }} 条证据</span>
        <small>导入后仍可在证据台账中调整关联</small>
      </div>
      <div class="preview-list">
        <div v-for="(item, index) in previews.slice(0, 5)" :key="`${item.title}-${index}`" class="preview-row">
          <span class="queue-index">{{ String(index + 1).padStart(2, '0') }}</span>
          <div class="preview-copy">
            <strong>{{ item.title }}</strong>
            <p>{{ item.excerpt.slice(0, 76) }}…</p>
          </div>
          <span class="kind-chip">{{ kindLabels[item.kind] }}</span>
          <span class="preview-date">{{ item.statedDate || '日期未识别' }}</span>
        </div>
        <p v-if="previews.length > 5" class="preview-more">
          另有 {{ previews.length - 5 }} 条记录，导入后可查看
        </p>
      </div>
    </div>

    <template #footer>
      <button class="button secondary" type="button" @click="emit('close')">取消</button>
      <button class="button primary" type="button" :disabled="!previews.length || parsing" @click="confirmImport">
        导入 {{ previews.length || '' }} 条证据
      </button>
    </template>
  </BaseModal>
</template>
