<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import type { DraftEdit, GroupView, HeadingView, ReferenceView } from '../types'

const props = defineProps<{
  group: GroupView | null
  heading: HeadingView | null
  selectedHeadingId: string | null
}>()

const emit = defineEmits<{
  updateHeading: [headingId: string, draft: DraftEdit]
  splitHeading: [headingId: string]
  selectHeading: [headingId: string]
  confirmGroup: [groupId: string]
  toggleLock: [groupId: string]
}>()

const tab = ref<'structure' | 'references'>('structure')
const draft = reactive<DraftEdit>({
  title: '',
  level: 2,
  numberMode: 'auto',
  manualNumber: '',
  body: '',
})

const headingSignature = computed(() =>
  props.heading
    ? JSON.stringify({
        id: props.heading.id,
        title: props.heading.title,
        level: props.heading.level,
        numberMode: props.heading.numberMode,
        manualNumber: props.heading.manualNumber,
        body: props.heading.body,
      })
    : '',
)

watch(
  headingSignature,
  () => {
    if (!props.heading) return
    draft.title = props.heading.title
    draft.level = props.heading.level
    draft.numberMode = props.heading.numberMode
    draft.manualNumber = props.heading.manualNumber
    draft.body = props.heading.body
  },
  { immediate: true },
)

watch(
  () => props.group?.group.id,
  () => {
    if (!props.group) return
    if (props.group.refs.some((reference) => reference.status !== 'resolved')) tab.value = 'references'
    else tab.value = 'structure'
  },
)

const warningCount = computed(
  () => props.group?.refs.filter((reference) => reference.status !== 'resolved').length ?? 0,
)

const statusText = {
  matched: '关系稳定',
  review: '需要复核',
  'missing-zh': '缺少中文',
  'missing-en': '缺少英文',
}

function applyDraft() {
  if (!props.heading) return
  emit('updateHeading', props.heading.id, { ...draft, title: draft.title.trim() })
}

function resetDraft() {
  if (!props.heading) return
  draft.title = props.heading.title
  draft.level = props.heading.level
  draft.numberMode = props.heading.numberMode
  draft.manualNumber = props.heading.manualNumber
  draft.body = props.heading.body
}

function refStatusLabel(reference: ReferenceView): string {
  if (reference.status === 'resolved') return '有效'
  if (reference.status === 'warning') return '需检查'
  return '已失效'
}
</script>

<template>
  <aside class="inspector">
    <template v-if="group">
      <div class="inspector-head">
        <div>
          <span class="eyebrow">GROUP INSPECTOR</span>
          <div class="inspector-title-row">
            <h2>{{ group.label }}</h2>
            <span class="status-pill" :class="`is-${group.status}`">
              <i></i>{{ statusText[group.status] }}
            </span>
          </div>
        </div>
        <button
          class="icon-button"
          :class="{ 'is-locked': group.group.locked }"
          :title="group.group.locked ? '解除锁定' : '锁定该对齐组'"
          @click="emit('toggleLock', group.group.id)"
        >
          <AppIcon :name="group.group.locked ? 'lock' : 'unlock'" :size="16" />
        </button>
      </div>

      <div class="inspector-tabs">
        <button :class="{ 'is-active': tab === 'structure' }" @click="tab = 'structure'">
          <AppIcon name="layers" :size="14" />
          结构
        </button>
        <button :class="{ 'is-active': tab === 'references' }" @click="tab = 'references'">
          <AppIcon name="link" :size="14" />
          引用
          <span v-if="warningCount" class="tab-warning">{{ warningCount }}</span>
        </button>
      </div>

      <div class="inspector-scroll">
        <template v-if="tab === 'structure'">
          <section class="inspector-section">
            <div class="section-title">
              <span>对齐关系</span>
              <span class="confidence-chip">{{ group.confidence }}%</span>
            </div>
            <div class="relation-card">
              <div class="relation-side">
                <div class="relation-label"><span class="mini-lang zh">中</span> 中文</div>
                <button
                  v-for="heading in group.zh"
                  :key="heading.id"
                  class="relation-item"
                  :class="{ 'is-active': selectedHeadingId === heading.id }"
                  @click="emit('selectHeading', heading.id)"
                >
                  <span>{{ heading.displayNumber }}</span>
                  <strong>{{ heading.title }}</strong>
                  <span
                    v-if="group.zh.length > 1 || group.en.length > 1"
                    class="relation-unlink"
                    title="拆出该标题"
                    @click.stop="emit('splitHeading', heading.id)"
                  >
                    <AppIcon name="unlink" :size="12" />
                  </span>
                </button>
                <div v-if="!group.zh.length" class="relation-missing">缺少中文原文</div>
              </div>
              <div class="relation-link">
                <span></span>
                <AppIcon :name="group.zh.length && group.en.length ? 'link' : 'warning'" :size="14" />
                <span></span>
                <small>{{ group.zh.length }}:{{ group.en.length }}</small>
              </div>
              <div class="relation-side is-en">
                <div class="relation-label"><span class="mini-lang en">EN</span> English</div>
                <button
                  v-for="heading in group.en"
                  :key="heading.id"
                  class="relation-item"
                  :class="{ 'is-active': selectedHeadingId === heading.id }"
                  @click="emit('selectHeading', heading.id)"
                >
                  <span>{{ heading.displayNumber }}</span>
                  <strong>{{ heading.title }}</strong>
                  <span
                    v-if="group.zh.length > 1 || group.en.length > 1"
                    class="relation-unlink"
                    title="拆出该标题"
                    @click.stop="emit('splitHeading', heading.id)"
                  >
                    <AppIcon name="unlink" :size="12" />
                  </span>
                </button>
                <div v-if="!group.en.length" class="relation-missing">Missing translation</div>
              </div>
            </div>
            <p class="relation-note">
              <AppIcon :name="group.status === 'matched' ? 'info' : 'warning'" :size="13" />
              {{ group.issue }}
            </p>
            <button
              v-if="group.status !== 'matched'"
              class="button button-outline button-full"
              @click="emit('confirmGroup', group.group.id)"
            >
              <AppIcon name="check" :size="15" />
              人工确认此对齐关系
            </button>
          </section>

          <section v-if="heading" class="inspector-section heading-editor">
            <div class="section-title">
              <span>标题设置</span>
              <span class="heading-id">{{ heading.docId === 'zh' ? '中文' : 'EN' }} · H{{ heading.level }}</span>
            </div>

            <label class="form-field">
              <span>标题文本</span>
              <input v-model="draft.title" type="text" />
            </label>

            <div class="form-grid">
              <label class="form-field">
                <span>层级</span>
                <select v-model.number="draft.level">
                  <option :value="1">H1</option>
                  <option :value="2">H2</option>
                  <option :value="3">H3</option>
                  <option :value="4">H4</option>
                </select>
              </label>
              <label class="form-field">
                <span>当前显示</span>
                <div class="number-preview">{{ heading.displayNumber }}</div>
              </label>
            </div>

            <div class="form-field">
              <span>编号方式</span>
              <div class="segmented-control">
                <button
                  v-for="mode in (['auto', 'manual', 'none'] as const)"
                  :key="mode"
                  :class="{ 'is-active': draft.numberMode === mode }"
                  @click="draft.numberMode = mode"
                >
                  {{ mode === 'auto' ? '自动' : mode === 'manual' ? '手动' : '无编号' }}
                </button>
              </div>
            </div>

            <label v-if="draft.numberMode === 'manual'" class="form-field">
              <span>手动编号</span>
              <input v-model="draft.manualNumber" type="text" placeholder="如 3.1 或 A" />
            </label>
            <p v-else-if="draft.numberMode === 'auto'" class="form-hint">
              <AppIcon name="sparkles" :size="13" />
              将按当前层级顺序自动计算，并同步更新后续标题。
            </p>

            <label class="form-field">
              <span>正文锚点</span>
              <textarea v-model="draft.body" rows="4"></textarea>
            </label>

            <div v-if="heading.duplicateCount > 1" class="duplicate-callout">
              <AppIcon name="layers" :size="14" />
              <span>
                检测到 {{ heading.duplicateCount - 1 }} 个同文标题。系统按编号与位置保持独立，不进行文本合并。
              </span>
            </div>

            <div class="editor-actions">
              <button class="text-button" @click="resetDraft">恢复当前值</button>
              <button class="button button-dark" @click="applyDraft">
                应用修改
              </button>
            </div>
          </section>
        </template>

        <template v-else>
          <section class="inspector-section reference-section">
            <div class="reference-summary">
              <div>
                <span>组内关联引用</span>
                <strong>{{ group.refs.length }}</strong>
              </div>
              <div :class="{ 'has-warning': warningCount }">
                <span>需要检查</span>
                <strong>{{ warningCount }}</strong>
              </div>
            </div>

            <div v-if="group.refs.length" class="reference-list">
              <article
                v-for="reference in group.refs"
                :key="reference.id"
                class="reference-card"
                :class="`is-${reference.status}`"
              >
                <div class="reference-head">
                  <span class="ref-doc">{{ reference.docId === 'zh' ? '中' : 'EN' }}</span>
                  <span class="ref-status" :class="`is-${reference.status}`">
                    <i></i>{{ refStatusLabel(reference) }}
                  </span>
                  <span class="ref-marker">{{ reference.marker }}</span>
                </div>
                <div class="reference-route">
                  <span>{{ reference.sourceTitle }}</span>
                  <AppIcon name="arrow-right" :size="13" />
                  <strong>{{ reference.targetDisplayNumber }} {{ reference.targetTitle }}</strong>
                </div>
                <p>“{{ reference.context }}”</p>
                <div v-if="reference.status !== 'resolved'" class="reference-warning">
                  <AppIcon name="warning" :size="13" />
                  {{ reference.message }}
                </div>
                <div v-else class="reference-counterpart">
                  <AppIcon name="link" :size="12" />
                  双语目标已同步
                </div>
              </article>
            </div>
            <div v-else class="reference-empty">
              <AppIcon name="link" :size="18" />
              <strong>此组暂无交叉引用</strong>
              <span>修改分组关系不会影响其他标题。</span>
            </div>
          </section>
        </template>
      </div>

      <div class="inspector-footer">
        <span><AppIcon name="info" :size="13" /> 修改仅保存在本机</span>
        <span v-if="group.group.locked"><AppIcon name="lock" :size="12" /> 已锁定</span>
      </div>
    </template>

    <div v-else class="inspector-empty">
      <div class="empty-orbit">
        <AppIcon name="layers" :size="24" />
      </div>
      <strong>选择一个标题组</strong>
      <span>查看对齐依据、编辑编号方式或检查交叉引用。</span>
    </div>
  </aside>
</template>
