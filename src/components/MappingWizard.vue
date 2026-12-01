<script setup lang="ts">
import { computed } from 'vue'
import type { FieldMapping, CanonicalField } from '../lib/types'
import { useLibrary } from '../composables/useLibrary'

interface Props {
  table: { headers: string[]; rows: string[][]; name: string; delimiter: string; rawText: string }
  mappings: FieldMapping[]
  keyTemplate: string
}

const props = defineProps<Props>()
const emit = defineEmits<{
  'update:mappings': [FieldMapping[]]
  'update:keyTemplate': [string]
  confirm: []
  cancel: []
}>()

const { prepareTableImport } = useLibrary()

const fieldOptions: Array<{ value: CanonicalField | ''; label: string }> = [
  { value: '', label: '不导入此列' },
  { value: 'key', label: '引用键 citation key' },
  { value: 'type', label: '文献类型' },
  { value: 'authors', label: '作者' },
  { value: 'year', label: '年份' },
  { value: 'title', label: '标题' },
  { value: 'journal', label: '期刊/来源' },
  { value: 'volume', label: '卷' },
  { value: 'issue', label: '期' },
  { value: 'pages', label: '页码' },
  { value: 'publisher', label: '出版社' },
  { value: 'place', label: '出版地' },
  { value: 'doi', label: 'DOI' },
  { value: 'url', label: 'URL' },
  { value: 'abstract', label: '摘要' },
  { value: 'language', label: '语言' },
  { value: 'keywords', label: '关键词' }
]

const previewRows = computed(() => props.table.rows.slice(0, 4))

function setMapping(column: string, field: CanonicalField | '') {
  const next = props.mappings.map((item) => (item.column === column ? { ...item, field } : item))
  emit('update:mappings', next)
}

function autoMap() {
  const next = props.mappings.map((item) => {
    const header = item.column.toLowerCase()
    const match = fieldOptions.find((option) => {
      if (!option.value) return false
      return header.includes(option.value) || aliases(option.value).some((alias) => header.includes(alias))
    })
    return { ...item, field: match?.value ?? '' }
  })
  emit('update:mappings', next)
}

function aliases(field: CanonicalField): string[] {
  const map: Record<CanonicalField, string[]> = {
    key: ['key', '键'],
    type: ['type', '类型'],
    authors: ['author', '作者'],
    year: ['year', 'date', '年'],
    title: ['title', '标题', '题名'],
    journal: ['journal', 'source', '期刊', '来源'],
    volume: ['vol', '卷'],
    issue: ['issue', 'number', '期'],
    pages: ['page', '页码'],
    publisher: ['publisher', '出版社'],
    place: ['place', 'address', '出版地'],
    doi: ['doi'],
    url: ['url', 'link', '链接'],
    abstract: ['abstract', '摘要'],
    language: ['language', '语言'],
    keywords: ['keyword', 'tag', '关键词']
  }
  return map[field]
}

function reparseWith(delimiter: string) {
  prepareTableImport(props.table.name, props.table.rawText, delimiter)
}
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('cancel')">
    <div class="modal">
      <div class="modal-header">
        <h2>字段映射：{{ table.name }}</h2>
        <button class="ghost" @click="emit('cancel')">✕</button>
      </div>
      <p class="muted">
        共 {{ table.rows.length }} 行，{{ table.headers.length }} 列。为每一列选择目标字段，未匹配列不会写入条目。
      </p>
      <div class="toolbar" style="margin-bottom: 12px">
        <button @click="autoMap">自动匹配字段</button>
        <button @click="reparseWith(',')">按逗号重新切分</button>
        <button @click="reparseWith('	')">按制表符重新切分</button>
        <button @click="reparseWith(';')">按分号重新切分</button>
      </div>
      <div class="table-wrap" style="max-height: 320px">
        <table class="data">
          <thead>
            <tr>
              <th>源列</th>
              <th>目标字段</th>
              <th>样例值</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="mapping in mappings" :key="mapping.column">
              <td><strong>{{ mapping.column }}</strong></td>
              <td>
                <select :value="mapping.field" @change="setMapping(mapping.column, ($event.target as HTMLSelectElement).value as CanonicalField | '')">
                  <option v-for="option in fieldOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
                </select>
              </td>
              <td class="muted small">
                {{ previewRows.map((row) => row[table.headers.indexOf(mapping.column)]).filter(Boolean).slice(0, 2).join(' / ') }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <h3>引用键生成模板</h3>
      <p class="muted small">当源数据缺少引用键时使用，占位符：<span class="kbd">{author}</span> <span class="kbd">{year}</span> <span class="kbd">{n}</span></p>
      <input :value="keyTemplate" @input="emit('update:keyTemplate', ($event.target as HTMLInputElement).value)" />
      <div class="toolbar" style="margin-top: 16px">
        <button class="primary" @click="emit('confirm')">确认映射并导入</button>
        <button @click="emit('cancel')">取消</button>
      </div>
    </div>
  </div>
</template>
