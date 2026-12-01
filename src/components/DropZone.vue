<script setup lang="ts">
import { ref } from 'vue'

const emit = defineEmits<{ (e: 'files', files: File[]): void }>()
const dragging = ref(false)
const inputRef = ref<HTMLInputElement | null>(null)

function onDrop(ev: DragEvent) {
  dragging.value = false
  const files = [...(ev.dataTransfer?.files ?? [])].filter((f) =>
    /\.csv$/i.test(f.name),
  )
  if (files.length) emit('files', files)
}

function onPick(ev: Event) {
  const files = [...((ev.target as HTMLInputElement).files ?? [])]
  if (files.length) emit('files', files)
  if (inputRef.value) inputRef.value.value = ''
}
</script>

<template>
  <div
    class="dropzone"
    :class="{ dragging }"
    @dragover.prevent="dragging = true"
    @dragleave.prevent="dragging = false"
    @drop.prevent="onDrop"
    @click="inputRef?.click()"
  >
    <p>拖入多个批次 CSV 文件，或点击选择</p>
    <p class="muted">所有解析均在浏览器本地完成，不会上传任何数据</p>
    <input
      ref="inputRef"
      type="file"
      accept=".csv,text/csv"
      multiple
      hidden
      @change="onPick"
    />
  </div>
</template>

<style scoped>
.dropzone {
  border: 2px dashed var(--border);
  border-radius: 10px;
  padding: 28px;
  text-align: center;
  cursor: pointer;
  background: #fafbfc;
}
.dropzone.dragging {
  border-color: var(--accent);
  background: #eff6ff;
}
.dropzone p { margin: 4px 0; }
</style>
