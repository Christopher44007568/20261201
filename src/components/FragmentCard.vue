<script setup lang="ts">
import { computed, ref } from 'vue'
import { useReviewStore, isResolved } from '../store/reviewStore'
import type { DiffFragment, ReviewStatus } from '../types'

const props = defineProps<{
  fragment: DiffFragment
}>()

const store = useReviewStore()
const showForm = ref(false)
const author = ref('')
const content = ref('')

const annotations = computed(() => store.annotationsFor(props.fragment.sid))

const currentStatus = computed<ReviewStatus>(() => {
  const key = `${props.fragment.sid}#t${props.fragment.transition}`
  return store.state.fragmentStatus[key] ?? 'pending'
})

const resolved = computed(() => isResolved(props.fragment.sid, props.fragment.transition))

const kindLabel = computed(() => {
  switch (props.fragment.kind) {
    case 'add':
      return '新增'
    case 'del':
      return '删除'
    case 'replace':
      return '替换'
    default:
      return '上下文'
  }
})

const statusLabel: Record<ReviewStatus, string> = {
  pending: '待确认',
  confirmed: '已确认',
  resolved: '已处理'
}

const anchorText = computed(() => {
  const fragment = props.fragment
  return fragment.newText || fragment.oldText
})

const submitAnnotation = (): void => {
  if (!content.value.trim()) return
  store.addAnnotation({
    sid: props.fragment.sid,
    transition: props.fragment.transition,
    kind: props.fragment.kind,
    author: author.value,
    content: content.value,
    anchorText: anchorText.value
  })
  content.value = ''
  showForm.value = false
}

const setStatus = (status: ReviewStatus): void => {
  store.setFragmentStatus(props.fragment.sid, props.fragment.transition, status)
}
</script>

<template>
  <section class="fragment" :class="[fragment.kind, { resolved }]">
    <div class="fragment-head">
      <span class="badge" :class="fragment.kind">{{ kindLabel }}</span>
      <span class="hint">锚点 sid：{{ fragment.sid }}</span>
      <span class="spacer"></span>
      <span class="status-pill" :class="currentStatus">{{ statusLabel[currentStatus] }}</span>
    </div>

    <div v-if="fragment.kind === 'replace' && fragment.inline" class="fragment-text">
      <template v-for="(part, index) in fragment.inline" :key="index">
        <mark v-if="part.kind === 'add'" class="rl-add">{{ part.text }}</mark>
        <mark v-else-if="part.kind === 'del'" class="rl-del">{{ part.text }}</mark>
        <template v-else>{{ part.text }}</template>
      </template>
    </div>
    <div v-else>
      <p v-if="fragment.oldText" class="fragment-text">
        <span class="label">旧文</span>
        <mark v-if="fragment.kind === 'del'" class="rl-del">{{ fragment.oldText }}</mark>
        <template v-else>{{ fragment.oldText }}</template>
      </p>
      <p v-if="fragment.newText" class="fragment-text">
        <span class="label">新文</span>
        <mark v-if="fragment.kind === 'add'" class="rl-add">{{ fragment.newText }}</mark>
        <template v-else>{{ fragment.newText }}</template>
      </p>
    </div>

    <div class="form-row">
      <button
        :class="{ active: currentStatus === 'pending' }"
        @click="setStatus('pending')"
      >
        标记待确认
      </button>
      <button
        :class="{ active: currentStatus === 'confirmed' }"
        @click="setStatus('confirmed')"
      >
        已确认
      </button>
      <button
        :class="{ active: currentStatus === 'resolved' }"
        @click="setStatus('resolved')"
      >
        标记已处理
      </button>
      <span class="spacer"></span>
      <button class="primary" @click="showForm = !showForm">
        {{ annotations.length ? `批注 (${annotations.length})` : '添加批注' }}
      </button>
    </div>

    <div v-if="annotations.length" class="annotation-block">
      <article v-for="annotation in annotations" :key="annotation.id" class="annotation-item">
        <div class="annotation-meta">
          <strong>{{ annotation.author }}</strong>
          <span>{{ new Date(annotation.createdAt).toLocaleString('zh-CN') }}</span>
          <span class="spacer"></span>
          <select
            :value="annotation.status"
            @change="store.updateAnnotationStatus(annotation.id, ($event.target as HTMLSelectElement).value as ReviewStatus)"
          >
            <option value="pending">待确认</option>
            <option value="confirmed">已确认</option>
            <option value="resolved">已处理</option>
          </select>
          <button class="ghost" @click="store.removeAnnotation(annotation.id)">删除</button>
        </div>
        <p style="margin: 4px 0">{{ annotation.content }}</p>
      </article>
    </div>

    <form
      v-if="showForm"
      class="annotation-block annotation-form"
      @submit.prevent="submitAnnotation"
    >
      <input v-model="author" placeholder="审阅人姓名（可选，默认「审阅人」）" />
      <textarea v-model="content" rows="3" placeholder="针对该新增 / 删除 / 替换片段填写批注…"></textarea>
      <div class="form-row">
        <span class="spacer"></span>
        <button type="button" @click="showForm = false">取消</button>
        <button type="button" class="primary" @click="submitAnnotation">保存批注</button>
      </div>
    </form>
  </section>
</template>
