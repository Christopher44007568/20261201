<script setup lang="ts">
import { ref } from 'vue'
import type { VersionSlot } from '../types'

const props = defineProps<{
  slot: VersionSlot
  existingLabel: string | null
}>()

const emit = defineEmits<{
  submit: [payload: { slot: VersionSlot; label: string; rawText: string }]
  close: []
}>()

const label = ref(props.existingLabel ?? `V${props.slot + 1} 版本`)
const rawText = ref('')
const error = ref('')

const readFile = (event: Event): void => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    rawText.value = String(reader.result ?? '')
  }
  reader.readAsText(file)
}

const handleSubmit = (): void => {
  if (!rawText.value.trim()) {
    error.value = '请粘贴法规文本或选择本地 .txt 文件。'
    return
  }
  if (!rawText.value.includes('第') || !rawText.value.includes('条')) {
    error.value = '未识别到「第X条」格式的条款，请检查文本。'
    return
  }
  emit('submit', { slot: props.slot, label: label.value, rawText: rawText.value })
}
</script>

<template>
  <div class="modal-mask" @click.self="emit('close')">
    <div class="modal import-dialog" role="dialog" aria-modal="true">
      <header>
        <span>导入 V{{ slot + 1 }} 版本（本地文本，不会上传）</span>
        <button class="ghost" @click="emit('close')">✕</button>
      </header>
      <div class="body">
        <label>
          版本名称
          <input v-model="label" placeholder="例如：2026 年修订稿" />
        </label>
        <label>
          选择本地 .txt 文件
          <input type="file" accept=".txt,text/plain" @change="readFile" />
        </label>
        <label>
          或直接粘贴全文（条款以「第X条」开头）
          <textarea
            v-model="rawText"
            rows="14"
            placeholder="第一条 ……&#10;第二条 ……"
          ></textarea>
        </label>
        <p v-if="error" class="hint" style="color: var(--del-line)">{{ error }}</p>
      </div>
      <footer>
        <button @click="emit('close')">取消</button>
        <button class="primary" @click="handleSubmit">导入到 V{{ slot + 1 }}</button>
      </footer>
    </div>
  </div>
</template>
