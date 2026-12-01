<script setup lang="ts">
import { computed, ref } from 'vue'
import type { BibEntry, EntryIssue, IssueCode, MergeGroup } from '../lib/types'
import { useLibrary } from '../composables/useLibrary'
import { formatAuthors } from '../lib/authors'
import EntryEditor from './EntryEditor.vue'

const { state, removeEntry } = useLibrary()

type Filter = 'all' | 'error' | 'warning' | 'duplicate' | 'clean'
const filter = ref<Filter>('all')
const search = ref('')
const editingId = ref<string | null>(null)

const filters: Array<{ value: Filter; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'error', label: '仅错误' },
  { value: 'warning', label: '仅警告' },
  { value: 'duplicate', label: '重复组' },
  { value: 'clean', label: '无问题' }
]

function entryIssues(entryId: string): EntryIssue[] {
  return state.issues[entryId] ?? []
}

function groupOf(entryId: string): MergeGroup | undefined {
  return state.mergeGroups.find((group) => group.entryIds.includes(entryId))
}

const rows = computed(() => {
  const keyword = search.value.trim().toLowerCase()
  return state.entries.filter((entry) => {
    const list = entryIssues(entry.id)
    const hasError = list.some((item) => item.severity === 'error')
    const hasWarning = list.some((item) => item.severity === 'warning')
    if (filter.value === 'error' && !hasError) return false
    if (filter.value === 'warning' && !hasWarning) return false
    if (filter.value === 'duplicate' && !groupOf(entry.id)) return false
    if (filter.value === 'clean' && list.length > 0) return false
    if (!keyword) return true
    const haystack = [entry.key, entry.title, formatAuthors(entry.authors), entry.doi, entry.journal]
      .join(' ')
      .toLowerCase()
    return haystack.includes(keyword)
  })
})

const editingEntry = computed<BibEntry | null>(() =>
  editingId.value ? state.entries.find((entry) => entry.id === editingId.value) ?? null : null
)

function codeLabel(code: IssueCode): string {
  const labels: Record<IssueCode, string> = {
    MISSING_AUTHOR: '缺作者',
    MISSING_YEAR: '缺年份',
    MISSING_TITLE: '缺标题',
    MISSING_VOLUME: '缺卷号',
    MISSING_ISSUE: '缺期号',
    MISSING_DOI: '缺 DOI',
    MISSING_KEY: '缺引用键',
    DUPLICATE_KEY: '引用键冲突',
    INVALID_YEAR: '年份无效',
    INVALID_DOI: 'DOI 无效',
    INVALID_PAGES: '页码异常',
    UNCITED_KEY: '未被正文引用',
    CITATION_MISSING: '正文缺书目',
    KEY_SYNC_CHANGED: '引用键已同步',
    DUPLICATE_RECORD: '重复文献'
  }
  return labels[code]
}

</script>

<template>
  <div class="card">
    <div class="toolbar">
      <h2 style="margin: 0">书目条目（{{ state.entries.length }}）</h2>
      <div class="spacer"></div>
      <input v-model="search" placeholder="搜索键、标题、作者、DOI" style="max-width: 280px" />
    </div>
    <div class="filters" style="margin-top: 12px">
      <button
        v-for="item in filters"
        :key="item.value"
        class="filter-chip"
        :class="{ active: filter === item.value }"
        @click="filter = item.value"
      >
        {{ item.label }}
      </button>
    </div>
    <div v-if="rows.length === 0" class="empty-state">
      暂无符合条件的条目，请先导入 BibTeX、RIS 或书目表。
    </div>
    <div v-else class="table-wrap">
      <table class="data">
        <thead>
          <tr>
            <th style="width: 150px">引用键</th>
            <th>作者 / 标题</th>
            <th style="width: 90px">年份</th>
            <th style="width: 150px">卷(期)/页</th>
            <th style="width: 180px">DOI</th>
            <th style="width: 200px">问题</th>
            <th style="width: 150px">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="entry in rows" :key="entry.id">
            <td>
              <code>{{ entry.key || '（空）' }}</code>
              <div><span class="pill neutral">{{ entry.sourceFormat }}</span></div>
            </td>
            <td>
              <strong>{{ entry.title || '（缺标题）' }}</strong>
              <div class="muted small">{{ formatAuthors(entry.authors) || '（缺作者）' }}</div>
              <div class="muted small" v-if="entry.journal">{{ entry.journal }}</div>
            </td>
            <td>{{ entry.year || '—' }}</td>
            <td class="small">
              <div v-if="entry.volume || entry.issue">Vol. {{ entry.volume || '—' }} ({{ entry.issue || '—' }})</div>
              <div v-if="entry.pages">p. {{ entry.pages }}</div>
              <span v-if="!entry.volume && !entry.issue && !entry.pages">—</span>
            </td>
            <td class="small"><code v-if="entry.doi">{{ entry.doi }}</code><span v-else>—</span></td>
            <td>
              <template v-if="entryIssues(entry.id).length">
                <span
                  v-for="item in entryIssues(entry.id).slice(0, 3)"
                  :key="item.code"
                  class="pill"
                  :class="item.severity"
                  style="margin: 2px"
                >
                  {{ codeLabel(item.code) }}
                </span>
              </template>
              <span v-else class="pill success">通过</span>
              <div v-if="groupOf(entry.id)" class="small" style="color: var(--warning); margin-top: 4px">
                重复组 {{ groupOf(entry.id)?.id }} · {{ groupOf(entry.id)?.entryIds.length }} 条
              </div>
            </td>
            <td>
              <div class="toolbar">
                <button @click="editingId = entry.id">修复</button>
                <button class="danger" @click="removeEntry(entry.id)">删除</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <EntryEditor
      v-if="editingEntry"
      :entry="editingEntry"
      @close="editingId = null"
    />
  </div>
</template>
