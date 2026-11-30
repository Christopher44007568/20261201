/**
 * 全局审阅状态（Vue reactive 单例，无需额外状态库）。
 *
 * 所有数据仅保存在浏览器 localStorage：不连接后端、模型 API、
 * 云存储或平台账号。批注与片段状态以 sid 为锚点存储，
 * 切换筛选、重新导入版本都不会影响其归属。
 */

import { computed, reactive, watch } from 'vue'
import { alignVersions } from '../lib/align'
import { buildSampleVersions } from '../lib/sampleData'
import {
  fragmentStateKey,
  type Annotation,
  type ChangeKind,
  type PersistedState,
  type RegulationVersion,
  type ReviewStatus,
  type VersionSlot
} from '../types'

const STORAGE_KEY = 'redline-reviewer:v1'

interface StoreState {
  versions: RegulationVersion[]
  annotations: Annotation[]
  fragmentStatus: Record<string, ReviewStatus>
  onlyUnresolved: boolean
  activeTransition: number
  activeArticleNumber: string | null
}

const state = reactive<StoreState>({
  versions: [],
  annotations: [],
  fragmentStatus: {},
  onlyUnresolved: false,
  activeTransition: 0,
  activeArticleNumber: null
})

const loadPersisted = (): void => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return
    const data = JSON.parse(raw) as PersistedState
    state.versions = Array.isArray(data.versions) ? data.versions : []
    state.annotations = Array.isArray(data.annotations) ? data.annotations : []
    state.fragmentStatus =
      data.fragmentStatus && typeof data.fragmentStatus === 'object'
        ? data.fragmentStatus
        : {}
  } catch (error) {
    console.warn('本地数据读取失败，已忽略：', error)
  }
}

loadPersisted()

watch(
  () =>
    JSON.stringify({
      versions: state.versions,
      annotations: state.annotations,
      fragmentStatus: state.fragmentStatus
    }),
  (serialized) => {
    try {
      localStorage.setItem(STORAGE_KEY, serialized)
    } catch (error) {
      console.warn('本地数据写入失败：', error)
    }
  }
)

const aligned = computed(() => alignVersions(state.versions))

const transitionCount = computed(() => Math.max(0, state.versions.length - 1))

const visibleArticles = computed(() => {
  const articles = aligned.value
  if (!state.onlyUnresolved) return articles
  return articles.filter((article) =>
    article.fragments.some(
      (fragment) => fragment.transition === state.activeTransition
        && !isResolved(fragment.sid, fragment.transition)
    )
  )
})

const unresolvedCount = computed(() => {
  const keys = new Set<string>()
  for (const article of aligned.value) {
    for (const fragment of article.fragments) {
      if (fragment.transition !== state.activeTransition) continue
      if (!isResolved(fragment.sid, fragment.transition)) {
        keys.add(fragmentStateKey(fragment.sid, fragment.transition))
      }
    }
  }
  return keys.size
})

export function isResolved(sid: string, transition: number): boolean {
  return state.fragmentStatus[fragmentStateKey(sid, transition)] === 'resolved'
}

export function useReviewStore() {
  const importVersion = (
    slot: VersionSlot,
    label: string,
    rawText: string
  ): void => {
    const version: RegulationVersion = {
      slot,
      label: label.trim() || `V${slot + 1} 版本`,
      importedAt: Date.now(),
      rawText
    }
    const index = state.versions.findIndex((item) => item.slot === slot)
    if (index === -1) {
      state.versions.push(version)
      state.versions.sort((a, b) => a.slot - b.slot)
    } else {
      state.versions.splice(index, 1, version)
    }
    state.activeTransition = Math.min(
      state.activeTransition,
      Math.max(0, state.versions.length - 2)
    )
  }

  const removeVersion = (slot: VersionSlot): void => {
    state.versions = state.versions.filter((item) => item.slot !== slot)
  }

  const loadSamples = (): void => {
    state.versions = buildSampleVersions()
    state.activeTransition = 0
    state.activeArticleNumber = null
  }

  const addAnnotation = (input: {
    sid: string
    transition: number
    kind: ChangeKind
    author: string
    content: string
    anchorText: string
  }): Annotation => {
    const annotation: Annotation = {
      id: `a${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 8)}`,
      sid: input.sid,
      transition: input.transition,
      kind: input.kind,
      createdAt: Date.now(),
      author: input.author.trim() || '审阅人',
      content: input.content.trim(),
      status: 'pending',
      anchorText: input.anchorText
    }
    state.annotations.push(annotation)
    const key = fragmentStateKey(input.sid, input.transition)
    if (!state.fragmentStatus[key]) {
      state.fragmentStatus[key] = 'pending'
    }
    return annotation
  }

  const updateAnnotationStatus = (
    id: string,
    status: ReviewStatus
  ): void => {
    const annotation = state.annotations.find((item) => item.id === id)
    if (annotation) annotation.status = status
  }

  const removeAnnotation = (id: string): void => {
    state.annotations = state.annotations.filter((item) => item.id !== id)
  }

  const setFragmentStatus = (
    sid: string,
    transition: number,
    status: ReviewStatus
  ): void => {
    state.fragmentStatus[fragmentStateKey(sid, transition)] = status
  }

  const toggleUnresolvedOnly = (): void => {
    state.onlyUnresolved = !state.onlyUnresolved
  }

  const setActiveTransition = (transition: number): void => {
    state.activeTransition = transition
  }

  const setActiveArticle = (number: string | null): void => {
    state.activeArticleNumber = number
  }

  const annotationsFor = (sid: string): Annotation[] =>
    state.annotations
      .filter((item) => item.sid === sid)
      .sort((a, b) => a.createdAt - b.createdAt)

  const exportJson = (): string =>
    JSON.stringify(
      {
        schema: 1,
        exportedAt: new Date().toISOString(),
        versions: state.versions,
        annotations: state.annotations,
        fragmentStatus: state.fragmentStatus
      } satisfies PersistedState & { schema: number; exportedAt: string },
      null,
      2
    )

  const importJson = (json: string): void => {
    const data = JSON.parse(json) as PersistedState
    state.versions = Array.isArray(data.versions) ? data.versions : []
    state.annotations = Array.isArray(data.annotations) ? data.annotations : []
    state.fragmentStatus =
      data.fragmentStatus && typeof data.fragmentStatus === 'object'
        ? data.fragmentStatus
        : {}
    state.activeTransition = 0
    state.activeArticleNumber = null
    state.onlyUnresolved = false
  }

  const resetAll = (): void => {
    state.versions = []
    state.annotations = []
    state.fragmentStatus = {}
    state.onlyUnresolved = false
    state.activeTransition = 0
    state.activeArticleNumber = null
    localStorage.removeItem(STORAGE_KEY)
  }

  return {
    state,
    aligned,
    visibleArticles,
    transitionCount,
    unresolvedCount,
    importVersion,
    removeVersion,
    loadSamples,
    addAnnotation,
    updateAnnotationStatus,
    removeAnnotation,
    setFragmentStatus,
    toggleUnresolvedOnly,
    setActiveTransition,
    setActiveArticle,
    annotationsFor,
    exportJson,
    importJson,
    resetAll
  }
}
