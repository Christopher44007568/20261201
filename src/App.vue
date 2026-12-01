<script setup lang="ts">
import { ref } from 'vue'
import Dashboard from './components/Dashboard.vue'
import FileImport from './components/FileImport.vue'
import EntryTable from './components/EntryTable.vue'
import DuplicatePanel from './components/DuplicatePanel.vue'
import CitationPanel from './components/CitationPanel.vue'
import SourcesPanel from './components/SourcesPanel.vue'
import { useLibrary } from './composables/useLibrary'

type Tab = 'dashboard' | 'import' | 'entries' | 'duplicates' | 'citations' | 'sources'

const activeTab = ref<Tab>('dashboard')
const { duplicateCount, issueCount } = useLibrary()

const tabs: Array<{ id: Tab; label: string }> = [
  { id: 'dashboard', label: '总览' },
  { id: 'import', label: '导入与映射' },
  { id: 'entries', label: '条目核对与修复' },
  { id: 'duplicates', label: '重复合并' },
  { id: 'citations', label: '正文引用同步' },
  { id: 'sources', label: '来源与导出' }
]
</script>

<template>
  <div class="app-shell">
    <header class="app-header">
      <div>
        <h1>参考文献格式核对台</h1>
        <p>BibTeX · RIS · 结构化书目表｜字段完整性核对、重复合并、引用键本地同步</p>
      </div>
      <span class="privacy-badge">● 纯本地运行 · 无任何网络请求</span>
    </header>

    <nav class="tabs">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        class="tab"
        :class="{ active: activeTab === tab.id }"
        @click="activeTab = tab.id"
      >
        {{ tab.label }}
        <span v-if="tab.id === 'duplicates' && duplicateCount" class="pill warning" style="margin-left: 6px">{{ duplicateCount }}</span>
        <span v-if="tab.id === 'entries' && issueCount.errors" class="pill error" style="margin-left: 6px">{{ issueCount.errors }}</span>
      </button>
    </nav>

    <Dashboard v-if="activeTab === 'dashboard'" />
    <FileImport v-else-if="activeTab === 'import'" />
    <EntryTable v-else-if="activeTab === 'entries'" />
    <DuplicatePanel v-else-if="activeTab === 'duplicates'" />
    <CitationPanel v-else-if="activeTab === 'citations'" />
    <SourcesPanel v-else-if="activeTab === 'sources'" />
  </div>
</template>
