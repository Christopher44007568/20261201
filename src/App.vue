<script setup lang="ts">
import { computed, ref } from 'vue'
import type { AttachmentFile, Chapter, ParsedTemplate } from './lib/types'
import { parseTemplate } from './lib/template'
import { parseChapter } from './lib/chapter'
import { autoAssign, buildReport, mergeDocument, type Assignments } from './lib/merge'
import { SAMPLE_ATTACHMENTS, SAMPLE_CHAPTERS, SAMPLE_TEMPLATE } from './lib/sample'
import SlotList from './components/SlotList.vue'
import ReportPanel from './components/ReportPanel.vue'
import PreviewPanel from './components/PreviewPanel.vue'

const template = ref<ParsedTemplate | null>(null)
const templateName = ref('')
const chapters = ref<Chapter[]>([])
const attachments = ref<AttachmentFile[]>([])
const slotOrder = ref<string[]>([])
const assignments = ref<Assignments>({})
const activeTab = ref<'report' | 'preview'>('report')
let chapterSeq = 0

function setTemplate(source: string, name: string) {
  const parsed = parseTemplate(source)
  template.value = parsed
  templateName.value = name
  slotOrder.value = parsed.slots.map((s) => s.id)
  assignments.value = autoAssign(parsed, chapters.value)
}

function addChapters(files: { name: string; content: string }[]) {
  const added = files.map((f) => parseChapter(f.name, f.content, chapterSeq++))
  chapters.value = [...chapters.value, ...added]
  if (template.value) {
    const next = { ...assignments.value }
    for (const slot of template.value.slots) {
      const current = next[slot.id]
      if (current && chapters.value.some((c) => c.id === current)) continue
      next[slot.id] = null
    }
    const auto = autoAssign(template.value, chapters.value)
    for (const slot of template.value.slots) {
      if (!next[slot.id]) next[slot.id] = auto[slot.id]
    }
    assignments.value = next
  }
}

function removeChapter(id: string) {
  chapters.value = chapters.value.filter((c) => c.id !== id)
  const next = { ...assignments.value }
  for (const key of Object.keys(next)) {
    if (next[key] === id) next[key] = null
  }
  assignments.value = next
}

async function onTemplateFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  setTemplate(await file.text(), file.name)
  ;(event.target as HTMLInputElement).value = ''
}

async function onChapterFiles(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  const loaded = await Promise.all(
    files.map(async (f) => ({ name: f.name, content: await f.text() })),
  )
  addChapters(loaded)
  input.value = ''
}

function onAttachmentFiles(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? []).map((f) => ({ name: f.name }))
  const known = new Set(attachments.value.map((a) => a.name))
  attachments.value = [...attachments.value, ...files.filter((f) => !known.has(f.name))]
  input.value = ''
}

function loadSample() {
  chapterSeq = 0
  chapters.value = []
  attachments.value = SAMPLE_ATTACHMENTS.map((name) => ({ name }))
  addChapters(SAMPLE_CHAPTERS.map((c) => ({ name: c.name, content: c.content })))
  setTemplate(SAMPLE_TEMPLATE, '示例模板.md')
}

function resetAll() {
  template.value = null
  templateName.value = ''
  chapters.value = []
  attachments.value = []
  slotOrder.value = []
  assignments.value = {}
  chapterSeq = 0
}

function moveSlot(slotId: string, direction: -1 | 1) {
  const order = [...slotOrder.value]
  const i = order.indexOf(slotId)
  const j = i + direction
  if (i < 0 || j < 0 || j >= order.length) return
  ;[order[i], order[j]] = [order[j], order[i]]
  slotOrder.value = order
}

function assignChapter(slotId: string, chapterId: string | null) {
  assignments.value = { ...assignments.value, [slotId]: chapterId }
}

const orderedSlots = computed(() => {
  if (!template.value) return []
  return slotOrder.value
    .map((id) => template.value!.slots.find((s) => s.id === id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s))
})

const merged = computed(() => {
  if (!template.value) {
    return { markdown: '', toc: [], totalWords: 0, footnoteCount: 0, footnoteIssues: [] }
  }
  return mergeDocument(template.value, chapters.value, assignments.value, slotOrder.value)
})

const report = computed(() => {
  if (!template.value) return null
  const r = buildReport(template.value, chapters.value, assignments.value, attachments.value)
  r.footnoteIssues = merged.value.footnoteIssues
  return r
})

function exportMarkdown() {
  const blob = new Blob([merged.value.markdown], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = '基金申请书-合并稿.md'
  a.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <header class="app-header">
    <h1>基金申请书章节合并包</h1>
    <label class="file-btn">
      导入模板
      <input type="file" accept=".md,.markdown,.txt" @change="onTemplateFile" hidden />
    </label>
    <label class="file-btn">
      导入章节
      <input type="file" accept=".md,.markdown,.txt" multiple @change="onChapterFiles" hidden />
    </label>
    <label class="file-btn">
      导入附件
      <input type="file" multiple @change="onAttachmentFiles" hidden />
    </label>
    <button @click="loadSample">加载示例</button>
    <button @click="resetAll">清空</button>
    <button class="primary" :disabled="!template" @click="exportMarkdown">导出合并稿</button>
  </header>

  <main class="app-main">
    <div class="left-col">
      <div class="panel">
        <h2>已导入材料</h2>
        <p class="hint">模板：{{ templateName || '（未导入）' }}</p>
        <p class="hint">
          章节：{{ chapters.length }} 个 · 附件：{{ attachments.length }} 个
        </p>
        <ul class="chapter-files">
          <li v-for="c in chapters" :key="c.id">
            <span>{{ c.fileName }}</span>
            <button @click="removeChapter(c.id)">移除</button>
          </li>
        </ul>
        <p class="hint" style="margin-top: 8px">
          模板指令：<code>&lt;!-- @slot 标题 | required | max:2000 --&gt;</code>、<code>&lt;!-- @attachment 名称 --&gt;</code>
        </p>
      </div>
      <SlotList
        :slots="orderedSlots"
        :assignments="assignments"
        :chapters="chapters"
        @move="moveSlot"
        @assign="assignChapter"
      />
    </div>

    <div class="right-col">
      <div class="tabs">
        <button :class="{ active: activeTab === 'report' }" @click="activeTab = 'report'">
          检查报告
        </button>
        <button :class="{ active: activeTab === 'preview' }" @click="activeTab = 'preview'">
          完整预览
        </button>
      </div>
      <div class="panel">
        <p v-if="!template" class="hint">导入模板与章节后，这里将显示检查结果与合并预览。</p>
        <template v-else>
          <ReportPanel v-if="activeTab === 'report' && report" :report="report" />
          <PreviewPanel v-else :merged="merged" />
        </template>
      </div>
    </div>
  </main>
</template>

<style scoped>
.file-btn {
  font-size: 13px;
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 4px 10px;
  cursor: pointer;
  background: var(--panel);
}
.file-btn:hover {
  border-color: var(--primary);
  color: var(--primary);
}
.app-header button {
  font-size: 13px;
}
.chapter-files {
  list-style: none;
  margin: 6px 0 0;
  padding: 0;
}
.chapter-files li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
  padding: 3px 0;
  gap: 8px;
}
.chapter-files span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.chapter-files button {
  font-size: 12px;
  padding: 1px 8px;
  flex-shrink: 0;
}
.tabs {
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
}
.tabs button {
  padding: 6px 16px;
}
.tabs button.active {
  background: var(--primary);
  border-color: var(--primary);
  color: #fff;
}
code {
  background: #f0f1f3;
  border-radius: 4px;
  padding: 1px 4px;
  font-size: 11px;
}
</style>
