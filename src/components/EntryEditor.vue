<script setup lang="ts">
import { computed, ref } from 'vue'
import type { BibEntry, CanonicalField } from '../lib/types'
import { useLibrary } from '../composables/useLibrary'
import { formatAuthors } from '../lib/authors'

const props = defineProps<{ entry: BibEntry }>()
const emit = defineEmits<{ close: [] }>()

const { updateEntry, updateEntryField } = useLibrary()
const authorText = ref(formatAuthors(props.entry.authors))
const keywordText = ref(props.entry.keywords.join(', '))
const saved = ref(false)

const issues = computed(() => useLibrary().state.issues[props.entry.id] ?? [])

const textFields: Array<{ field: CanonicalField; label: string; placeholder?: string }> = [
  { field: 'key', label: '引用键', placeholder: '如 smith2024deep' },
  { field: 'title', label: '标题' },
  { field: 'journal', label: '期刊 / 来源' },
  { field: 'year', label: '年份', placeholder: '四位数字年份' },
  { field: 'volume', label: '卷' },
  { field: 'issue', label: '期' },
  { field: 'pages', label: '页码' },
  { field: 'publisher', label: '出版社' },
  { field: 'place', label: '出版地' },
  { field: 'doi', label: 'DOI' },
  { field: 'url', label: 'URL' },
  { field: 'language', label: '语言' }
]

function onTextInput(field: CanonicalField, event: Event) {
  const value = (event.target as HTMLInputElement).value
  updateEntryField(props.entry.id, field, value)
  saved.value = true
  window.setTimeout(() => (saved.value = false), 1200)
}

function saveAuthors() {
  updateEntryField(props.entry.id, 'authors', authorText.value)
}

function saveKeywords() {
  updateEntryField(props.entry.id, 'keywords', keywordText.value)
}

function setType(event: Event) {
  updateEntry(props.entry.id, { type: (event.target as HTMLSelectElement).value as BibEntry['type'] })
}
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <div class="modal">
      <div class="modal-header">
        <h2>逐条修复</h2>
        <div class="toolbar">
          <span v-if="saved" class="pill success">已自动保存并同步</span>
          <button class="ghost" @click="emit('close')">✕</button>
        </div>
      </div>

      <div v-if="issues.length" style="margin-bottom: 14px">
        <ul class="issue-list">
          <li v-for="item in issues" :key="item.code" :class="item.severity">
            <strong>{{ item.severity === 'error' ? '错误' : '警告' }}：</strong>{{ item.message }}
          </li>
        </ul>
      </div>
      <div v-else class="pill success">当前条目已通过全部检查</div>

      <div class="field-row" style="margin-top: 16px">
        <label>文献类型</label>
        <select :value="entry.type" @change="setType">
          <option value="article">期刊文章 article</option>
          <option value="book">图书 book</option>
          <option value="inbook">书中章节 inbook</option>
          <option value="incollection">论文集章节 incollection</option>
          <option value="inproceedings">会议论文 inproceedings</option>
          <option value="thesis">学位论文 thesis</option>
          <option value="report">报告 report</option>
          <option value="misc">其他 misc</option>
          <option value="other">未分类 other</option>
        </select>
      </div>

      <div class="field-row">
        <label>作者</label>
        <div>
          <textarea v-model="authorText" rows="2" @blur="saveAuthors" placeholder="Smith, John and 张三"></textarea>
          <p class="muted small">支持 “姓, 名 and 姓, 名”、分号或换行分隔</p>
        </div>
      </div>

      <div v-for="item in textFields" :key="item.field" class="field-row">
        <label>{{ item.label }}</label>
        <input
          :value="(entry as unknown as Record<string, string>)[item.field]"
          :placeholder="item.placeholder"
          @input="onTextInput(item.field, $event)"
        />
      </div>

      <div class="field-row">
        <label>关键词</label>
        <textarea v-model="keywordText" rows="2" @blur="saveKeywords"></textarea>
      </div>

      <p class="muted small">
        修改引用键后，系统会自动同步替换已导入正文中的对应引用命令（如 <span class="kbd">\cite{...}</span>），并记录重命名历史。
      </p>
    </div>
  </div>
</template>
