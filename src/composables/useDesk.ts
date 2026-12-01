import { computed, reactive, ref } from 'vue'
import {
  buildHeadingIndex,
  getGroupStatus,
  groupIssue,
  groupLabel,
  mergeGroups,
  splitHeadingFromGroup,
} from '../core/alignment'
import { computeRecomputeScope } from '../core/incremental'
import { computeDisplayNumbers, sortHeadings } from '../core/numbering'
import { buildReferenceViews, groupReferences } from '../core/references'
import { seedState } from '../data/seed'
import type {
  DeskSnapshot,
  DeskState,
  DraftEdit,
  GroupView,
  Heading,
  HeadingView,
  RecomputeScope,
} from '../types'

const STORAGE_KEY = 'parallel-docs-desk:v1'
const HISTORY_LIMIT = 40

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function createState(source = seedState): DeskState {
  return clone(source) as DeskState
}

function loadState(): DeskState {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return createState()
    const parsed = JSON.parse(saved) as DeskState
    if (!Array.isArray(parsed.headings) || !Array.isArray(parsed.groups)) return createState()
    return { ...createState(), ...parsed }
  } catch {
    return createState()
  }
}

function snapshot(state: DeskState): DeskSnapshot {
  return clone({
    revision: state.revision,
    headings: state.headings,
    groups: state.groups,
    references: state.references,
    selectedGroupId: state.selectedGroupId,
    docs: state.docs,
  })
}

const state = reactive<DeskState>(loadState())
const history = ref<DeskSnapshot[]>([])
const future = ref<DeskSnapshot[]>([])
const lastScope = ref<RecomputeScope>({
  reason: '载入工作区',
  tocIds: state.headings.map((heading) => heading.id),
  refIds: state.references.map((reference) => reference.id),
  groupIds: state.groups.map((group) => group.id),
  summary: `左目录 ${state.headings.filter((heading) => heading.docId === 'zh').length} 项 · 右目录 ${state.headings.filter((heading) => heading.docId === 'en').length} 项`,
})
const selectedHeadingId = ref<string | null>('en-03')
const selectedGroupForMerge = ref<string[]>([])
const toast = ref<{ message: string; tone: 'success' | 'info' | 'warning' } | null>(null)
const pulseGroupId = ref<string | null>(null)
let toastTimer: number | undefined
let pulseTimer: number | undefined

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    showToast('本地存储空间不足，当前修改仍保留在页面内。', 'warning')
  }
}

function showToast(message: string, tone: 'success' | 'info' | 'warning' = 'success') {
  toast.value = { message, tone }
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toast.value = null
  }, 3600)
}

function applySnapshot(next: DeskSnapshot) {
  state.revision = next.revision
  state.headings = clone(next.headings)
  state.groups = clone(next.groups)
  state.references = clone(next.references)
  state.selectedGroupId = next.selectedGroupId
  state.docs = clone(next.docs)
}

function commit(reason: string, mutate: () => void) {
  const before = snapshot(state)
  mutate()
  state.revision += 1
  state.docs.zh.editedAt = '刚刚'
  state.docs.en.editedAt = '刚刚'
  const after = snapshot(state)
  lastScope.value = computeRecomputeScope(before, after, reason)
  history.value.push(before)
  if (history.value.length > HISTORY_LIMIT) history.value.shift()
  future.value = []
  persist()
}

const headingIndex = computed(() => buildHeadingIndex(state.groups, state.headings))
const displayNumbers = computed(() => computeDisplayNumbers(state.headings))
const referenceViews = computed(() =>
  buildReferenceViews({ headings: state.headings, groups: state.groups, references: state.references }),
)

const duplicateCounts = computed(() => {
  const counts = new Map<string, number>()
  for (const heading of state.headings) {
    const key = `${heading.docId}:${heading.title}:${heading.body}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
})

const headingViews = computed<HeadingView[]>(() =>
  sortHeadings(state.headings).map((heading) => ({
    ...heading,
    displayNumber: displayNumbers.value.get(heading.id) ?? '—',
    groupId: headingIndex.value.groupByHeading.get(heading.id) ?? null,
    counterpartIds: headingIndex.value.counterpartByHeading.get(heading.id) ?? [],
    inGroupCount: headingIndex.value.inGroupCount.get(heading.id) ?? 1,
    duplicateCount: duplicateCounts.value.get(`${heading.docId}:${heading.title}:${heading.body}`) ?? 1,
  })),
)

const headingViewMap = computed(() => new Map(headingViews.value.map((heading) => [heading.id, heading])))

const groupViews = computed<GroupView[]>(() =>
  state.groups.map((group, index) => {
    const status = getGroupStatus(group)
    const zh = group.zh
      .map((id) => headingViewMap.value.get(id))
      .filter((heading): heading is HeadingView => Boolean(heading))
    const en = group.en
      .map((id) => headingViewMap.value.get(id))
      .filter((heading): heading is HeadingView => Boolean(heading))
    return {
      group,
      zh,
      en,
      status,
      label: groupLabel(group, index),
      confidence: group.confidence,
      issue: groupIssue(group),
      refs: groupReferences(group, referenceViews.value),
    }
  }),
)

const selectedGroup = computed(() =>
  groupViews.value.find((group) => group.group.id === state.selectedGroupId) ?? null,
)

const selectedHeading = computed(() => {
  if (!selectedHeadingId.value) return null
  return headingViewMap.value.get(selectedHeadingId.value) ?? null
})

const stats = computed(() => {
  const matched = groupViews.value.filter((group) => group.status === 'matched').length
  const review = groupViews.value.filter((group) => group.status === 'review').length
  const missing = groupViews.value.filter(
    (group) => group.status === 'missing-en' || group.status === 'missing-zh',
  ).length
  const warningRefs = referenceViews.value.filter((reference) => reference.status === 'warning').length
  const brokenRefs = referenceViews.value.filter((reference) => reference.status === 'broken').length
  const autoNumbers = state.headings.filter((heading) => heading.numberMode === 'auto').length
  const manualNumbers = state.headings.filter((heading) => heading.numberMode === 'manual').length
  const duplicateGroups = [...duplicateCounts.value.values()].filter((count) => count > 1).length
  const scored = groupViews.value.filter((group) => group.zh.length && group.en.length)
  const averageConfidence = scored.length
    ? Math.round(scored.reduce((total, group) => total + group.confidence, 0) / scored.length)
    : 0

  return {
    matched,
    review,
    missing,
    warningRefs,
    brokenRefs,
    autoNumbers,
    manualNumbers,
    duplicateGroups,
    averageConfidence,
    totalGroups: groupViews.value.length,
  }
})

const unalignedHeadings = computed(() =>
  headingViews.value.filter((heading) => !heading.groupId || heading.counterpartIds.length === 0),
)

const canUndo = computed(() => history.value.length > 0)
const canRedo = computed(() => future.value.length > 0)

function selectGroup(groupId: string) {
  state.selectedGroupId = groupId
  const group = groupViews.value.find((item) => item.group.id === groupId)
  const firstHeading = group?.zh[0] ?? group?.en[0]
  if (firstHeading) selectedHeadingId.value = firstHeading.id
}

function selectHeading(headingId: string) {
  selectedHeadingId.value = headingId
  const groupId = headingIndex.value.groupByHeading.get(headingId)
  if (groupId) state.selectedGroupId = groupId
}

function toggleGroupForMerge(groupId: string) {
  if (selectedGroupForMerge.value.includes(groupId)) {
    selectedGroupForMerge.value = selectedGroupForMerge.value.filter((id) => id !== groupId)
  } else {
    selectedGroupForMerge.value = [...selectedGroupForMerge.value, groupId]
  }
}

function clearMergeSelection() {
  selectedGroupForMerge.value = []
}

function updateHeading(headingId: string, draft: DraftEdit) {
  const heading = state.headings.find((item) => item.id === headingId)
  if (!heading) return
  commit('修改标题与编号规则', () => {
    heading.title = draft.title.trim() || heading.title
    heading.level = draft.level
    heading.numberMode = draft.numberMode
    heading.manualNumber = draft.manualNumber
    heading.body = draft.body
  })
  showToast('标题已更新，受影响目录、编号与引用已同步。')
}

function toggleHeadingNumber(headingId: string) {
  const heading = state.headings.find((item) => item.id === headingId)
  if (!heading) return
  commit('切换编号方式', () => {
    heading.numberMode = heading.numberMode === 'auto' ? 'manual' : 'auto'
    if (heading.numberMode === 'manual' && !heading.manualNumber) {
      heading.manualNumber = displayNumbers.value.get(heading.id) ?? ''
    }
  })
}

function splitHeading(headingId: string) {
  const currentGroupId = headingIndex.value.groupByHeading.get(headingId)
  if (!currentGroupId) return
  let detachedId: string | null = null
  commit('拆分标题组', () => {
    const nextGroups = splitHeadingFromGroup(state.groups, headingId)
    detachedId =
      nextGroups.find(
        (group) =>
          !state.groups.some((existing) => existing.id === group.id) &&
          (group.zh.includes(headingId) || group.en.includes(headingId)),
      )?.id ?? null
    state.groups = nextGroups
    if (detachedId) state.selectedGroupId = detachedId
  })
  if (detachedId) {
    pulseGroupId.value = detachedId
    window.clearTimeout(pulseTimer)
    pulseTimer = window.setTimeout(() => (pulseGroupId.value = null), 900)
  }
  showToast('已拆分为独立标题组，关联引用会即时重新校验。', 'info')
}

function mergeSelectedGroups() {
  if (selectedGroupForMerge.value.length < 2) return
  const selected = [...selectedGroupForMerge.value]
  const anchorId =
    state.groups.find((group) => selected.includes(group.id))?.id ?? selected[0]
  commit('重连标题组', () => {
    state.groups = mergeGroups(state.groups, selected)
    state.selectedGroupId = anchorId
  })
  selectedGroupForMerge.value = []
  pulseGroupId.value = anchorId
  window.clearTimeout(pulseTimer)
  pulseTimer = window.setTimeout(() => (pulseGroupId.value = null), 900)
  showToast('标题组已重连，两侧目录、交叉引用与失效提示已同步。')
}

function confirmGroup(groupId: string) {
  const group = state.groups.find((item) => item.id === groupId)
  if (!group) return
  commit('确认对齐组', () => {
    group.confidence = 100
    group.locked = true
    group.origin = 'manual'
    group.note = '已由编辑人工确认。'
  })
  showToast('对齐关系已确认。')
}

function toggleGroupLock(groupId: string) {
  const group = state.groups.find((item) => item.id === groupId)
  if (!group) return
  commit('更新分组锁定', () => {
    group.locked = !group.locked
  })
}

function undo() {
  const previous = history.value.pop()
  if (!previous) return
  const current = snapshot(state)
  future.value.push(current)
  const scope = computeRecomputeScope(current, previous, '撤销操作')
  applySnapshot(previous)
  lastScope.value = scope
  persist()
  showToast('已撤销，两侧结构与编号已恢复。', 'info')
}

function redo() {
  const next = future.value.pop()
  if (!next) return
  const current = snapshot(state)
  history.value.push(current)
  const scope = computeRecomputeScope(current, next, '重做操作')
  applySnapshot(next)
  lastScope.value = scope
  persist()
  showToast('已重做对齐修改。', 'info')
}

function resetWorkspace() {
  const before = snapshot(state)
  applySnapshot(createState())
  const after = snapshot(state)
  lastScope.value = computeRecomputeScope(before, after, '重置示例')
  history.value = []
  future.value = []
  persist()
  showToast('工作区已重置为初始示例。', 'info')
}

function exportReport() {
  const lines = [
    '# 双语文档结构对齐报告',
    '',
    `- 对齐组：${stats.value.totalGroups}`,
    `- 已对齐：${stats.value.matched}`,
    `- 待复核：${stats.value.review}`,
    `- 翻译缺项：${stats.value.missing}`,
    `- 引用警告：${stats.value.warningRefs + stats.value.brokenRefs}`,
    '',
    '| 分组 | 中文 | 英文 | 状态 | 置信度 |',
    '| --- | --- | --- | --- | --- |',
    ...groupViews.value.map(
      (view) =>
        `| ${view.label} | ${view.zh.map((heading) => `${heading.displayNumber} ${heading.title}`).join(' / ') || '—'} | ${view.en.map((heading) => `${heading.displayNumber} ${heading.title}`).join(' / ') || '—'} | ${view.status} | ${view.confidence}% |`,
    ),
  ]
  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'alignment-report.md'
  anchor.click()
  URL.revokeObjectURL(url)
  showToast('对齐报告已导出到浏览器下载目录。')
}

function patchHeadingNumberStyle(heading: Heading) {
  return heading.numberMode === 'auto' ? '自动' : heading.numberMode === 'manual' ? '手动' : '无编号'
}

export function useDesk() {
  return {
    state,
    history,
    future,
    lastScope,
    toast,
    pulseGroupId,
    selectedHeadingId,
    selectedHeading,
    selectedGroup,
    selectedGroupForMerge,
    headingViews,
    referenceViews,
    groupViews,
    unalignedHeadings,
    stats,
    canUndo,
    canRedo,
    commit,
    selectGroup,
    selectHeading,
    toggleGroupForMerge,
    clearMergeSelection,
    updateHeading,
    toggleHeadingNumber,
    splitHeading,
    mergeSelectedGroups,
    confirmGroup,
    toggleGroupLock,
    undo,
    redo,
    resetWorkspace,
    exportReport,
    patchHeadingNumberStyle,
    showToast,
  }
}
