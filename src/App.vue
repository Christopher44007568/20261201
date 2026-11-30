<script setup lang="ts">
import { computed, ref } from 'vue'
import { useReviewStore, isResolved } from './store/reviewStore'
import ArticleCard from './components/ArticleCard.vue'
import ImportDialog from './components/ImportDialog.vue'
import type { VersionSlot } from './types'

const store = useReviewStore()
const importSlot = ref<VersionSlot | null>(null)

const slots: VersionSlot[] = [0, 1, 2]

const transitionOptions = computed(() =>
  Array.from({ length: store.transitionCount.value }, (_, transition) => {
    const left = store.state.versions[transition]?.label ?? `V${transition + 1}`
    const right = store.state.versions[transition + 1]?.label ?? `V${transition + 2}`
    return { transition, label: `${left} → ${right}` }
  })
)

const navItems = computed(() =>
  store.visibleArticles.value.map((article) => ({
    number: article.number,
    changed: article.changed,
    unresolved: article.fragments
      .filter((fragment) => fragment.transition === store.state.activeTransition)
      .some((fragment) => !isResolved(fragment.sid, fragment.transition))
  }))
)

const openImport = (slot: VersionSlot): void => {
  importSlot.value = slot
}

const handleImport = (payload: {
  slot: VersionSlot
  label: string
  rawText: string
}): void => {
  store.importVersion(payload.slot, payload.label, payload.rawText)
  importSlot.value = null
}

const fileInput = ref<HTMLInputElement | null>(null)

const pickBackupFile = (): void => {
  fileInput.value?.click()
}

const confirmReset = (): void => {
  if (window.confirm('确认清空全部版本、批注与审阅状态？')) {
    store.resetAll()
  }
}

const exportData = (): void => {
  const blob = new Blob([store.exportJson()], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `redline-review-${Date.now()}.json`
  anchor.click()
  URL.revokeObjectURL(url)
}

const importDataFile = (event: Event): void => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    try {
      store.importJson(String(reader.result ?? ''))
    } catch (error) {
      window.alert(`备份文件无法解析：${String(error)}`)
    }
  }
  reader.readAsText(file)
  input.value = ''
}

const scrollToArticle = (number: string): void => {
  store.setActiveArticle(number)
  document
    .querySelector(`[data-number="${CSS.escape(number)}"]`)
    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const ready = computed(() => store.state.versions.length >= 2)
</script>

<template>
  <div class="app-shell">
    <header class="app-header">
      <div>
        <h1>法规条文红线审阅器</h1>
        <div class="subtitle">
          三版本按条款编号对齐 · 纯浏览器本地数据 · 无后端 / 无模型 API / 无云存储
        </div>
      </div>
    </header>

    <div class="toolbar">
      <button
        v-for="slot in slots"
        :key="slot"
        @click="openImport(slot)"
      >
        导入 V{{ slot + 1 }}
      </button>
      <button v-if="!store.state.versions.length" class="primary" @click="store.loadSamples()">
        载入示例三版本
      </button>
      <span class="spacer"></span>
      <button :disabled="!store.state.versions.length" @click="exportData">导出备份</button>
      <button @click="pickBackupFile">导入备份</button>
      <input
        ref="fileInput"
        type="file"
        accept="application/json,.json"
        hidden
        @change="importDataFile"
      />
      <button :disabled="!store.state.versions.length" @click="confirmReset">清空</button>
    </div>

    <div v-if="!ready" class="panel empty-state">
      <p>请依次导入至少两个连续版本（推荐三个），条款需以「第X条」开头。</p>
      <p class="hint">所有文本仅保存在当前浏览器的 localStorage 中，不会发起任何网络请求。</p>
      <div class="actions">
        <button class="primary" @click="store.loadSamples()">先看示例三版本</button>
      </div>
    </div>

    <template v-else>
      <div class="toolbar">
        <div class="transition-tabs">
          <button
            v-for="option in transitionOptions"
            :key="option.transition"
            :class="{ active: store.state.activeTransition === option.transition }"
            @click="store.setActiveTransition(option.transition)"
          >
            {{ option.label }}
          </button>
        </div>
        <span class="spacer"></span>
        <button
          :class="{ active: store.state.onlyUnresolved }"
          @click="store.toggleUnresolvedOnly()"
        >
          {{ store.state.onlyUnresolved ? '显示全部条款' : '只看未处理变更' }}
        </button>
        <span class="version-chip">未处理片段 {{ store.unresolvedCount.value }} 项</span>
      </div>

      <div class="layout">
        <aside class="panel">
          <div class="panel-title">
            <span>条款目录</span>
            <span class="hint">{{ navItems.length }} 条</span>
          </div>
          <nav class="article-nav">
            <button
              v-for="item in navItems"
              :key="item.number"
              class="nav-item"
              :class="{ active: store.state.activeArticleNumber === item.number }"
              @click="scrollToArticle(item.number)"
            >
              <span>
                <span v-if="item.unresolved" class="dot pending"></span>
                <span v-else-if="item.changed" class="dot replace"></span>
                {{ item.number }}
              </span>
              <span class="meta">{{ item.changed ? '有变更' : '无变化' }}</span>
            </button>
          </nav>
        </aside>

        <main class="panel">
          <ArticleCard
            v-for="article in store.visibleArticles.value"
            :key="article.number"
            v-memo="[
              article.number,
              store.state.activeTransition,
              store.state.annotations.length,
              store.state.onlyUnresolved,
              store.state.fragmentStatus
            ]"
            :article="article"
          />
          <div v-if="!store.visibleArticles.value.length" class="empty-state">
            当前筛选下没有未处理变更，可切换回「显示全部条款」。
          </div>
        </main>
      </div>
    </template>

    <ImportDialog
      v-if="importSlot !== null"
      :slot="importSlot"
      :existing-label="store.state.versions.find((item) => item.slot === importSlot)?.label ?? null"
      @submit="handleImport"
      @close="importSlot = null"
    />
  </div>
</template>
