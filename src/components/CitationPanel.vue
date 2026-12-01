<script setup lang="ts">
import { computed } from 'vue'
import { useLibrary } from '../composables/useLibrary'
import { scanCitations } from '../lib/citations'

const { state, setDocumentText } = useLibrary()

const scan = computed(() => {
  const knownKeys = new Set(state.entries.map((entry) => entry.key))
  return scanCitations(state.documentText, knownKeys)
})

const renameHistory = computed(() => state.renames)

function onInput(event: Event) {
  setDocumentText((event.target as HTMLTextAreaElement).value)
}

function loadManuscript(file: File | undefined) {
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => setDocumentText(String(reader.result ?? ''))
  reader.readAsText(file)
}

const uncitedEntries = computed(() =>
  state.entries.filter((entry) => entry.key && !scan.value.uniqueKeys.has(entry.key))
)
</script>

<template>
  <div class="grid two">
    <div class="card">
      <h2>正文引用键核对</h2>
      <p class="muted small">
        粘贴或打开 LaTeX / Markdown 正文，自动识别 <span class="kbd">\cite{...}</span>、
        <span class="kbd">\parencite</span>、<span class="kbd">\textcite</span> 等命令。正文仅保留在本地浏览器。
      </p>
      <label>
        <input type="file" accept=".tex,.txt,.md" hidden @change="loadManuscript(($event.target as HTMLInputElement).files?.[0])" />
        <span class="filter-chip" role="button">打开正文文件</span>
      </label>
      <textarea
        :value="state.documentText"
        @input="onInput"
        rows="16"
        placeholder="例如：深度学习方法被广泛采用\cite{smith2024deep,li2023survey}。"
        style="margin-top: 10px"
      ></textarea>
    </div>

    <div class="card">
      <h2>同步状态</h2>
      <div class="grid three">
        <div class="stat"><div class="value">{{ scan.keys.length }}</div><div class="label">引用次数</div></div>
        <div class="stat"><div class="value">{{ scan.uniqueKeys.size }}</div><div class="label">不同引用键</div></div>
        <div class="stat"><div class="value" :style="{ color: scan.unresolved.length ? 'var(--error)' : 'var(--success)' }">{{ scan.unresolved.length }}</div><div class="label">书目缺失键</div></div>
      </div>
      <h3>正文存在但书目缺失</h3>
      <div v-if="scan.unresolved.length === 0" class="pill success">全部引用键均可匹配</div>
      <ul v-else class="issue-list">
        <li v-for="key in scan.unresolved" :key="key" class="error">
          <code>{{ key }}</code>：书目中不存在，需补建条目或修正引用键
        </li>
      </ul>
      <h3>书目中未被正文引用（{{ uncitedEntries.length }}）</h3>
      <div class="table-wrap" style="max-height: 200px">
        <table class="data">
          <tbody>
            <tr v-for="entry in uncitedEntries" :key="entry.id">
              <td><code>{{ entry.key }}</code></td>
              <td class="muted small">{{ entry.title }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <h3>引用键重命名同步记录</h3>
      <div v-if="renameHistory.length === 0" class="muted small">暂无修改</div>
      <ul v-else class="issue-list">
        <li v-for="(item, index) in renameHistory" :key="index" class="small">
          <code>{{ item.from }}</code> → <code>{{ item.to }}</code>
          <span class="pill success">正文已同步</span>
        </li>
      </ul>
    </div>
  </div>
</template>
