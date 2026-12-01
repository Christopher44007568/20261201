<script setup lang="ts">
import AppIcon from './AppIcon.vue'
import type { GroupView, HeadingView } from '../types'

defineProps<{
  view: GroupView
  selected: boolean
  checked: boolean
  selectedHeadingId: string | null
  pulse: boolean
}>()

defineEmits<{
  selectGroup: []
  selectHeading: [headingId: string]
  toggleCheck: []
  splitHeading: [headingId: string]
}>()

const statusText = {
  matched: '已对齐',
  review: '待复核',
  'missing-zh': '缺中文',
  'missing-en': '缺英文',
}

function refsWarning(view: GroupView): number {
  return view.refs.filter((reference) => reference.status !== 'resolved').length
}

function headingLevelStyle(heading: HeadingView) {
  return { '--heading-level': heading.level - 1 }
}
</script>

<template>
  <article
    class="group-card"
    :class="{
      'is-selected': selected,
      'is-checked': checked,
      'is-pulse': pulse,
      'has-warning': view.status !== 'matched' || refsWarning(view) > 0,
    }"
    @click="$emit('selectGroup')"
  >
    <div class="group-card-head">
      <div class="group-identity">
        <button
          class="check-box"
          :class="{ 'is-on': checked }"
          :aria-label="checked ? '取消选择该组' : '选择该组以重连'"
          @click.stop="$emit('toggleCheck')"
        >
          <AppIcon v-if="checked" name="check" :size="12" :stroke-width="2.4" />
        </button>
        <span class="group-index">{{ view.label }}</span>
        <span class="status-pill" :class="`is-${view.status}`">
          <i></i>{{ statusText[view.status] }}
        </span>
        <span v-if="view.group.zh.length > 1 || view.group.en.length > 1" class="ratio-pill">
          <AppIcon name="split" :size="12" />
          {{ view.group.zh.length }} : {{ view.group.en.length }}
        </span>
      </div>
      <div class="group-meta">
        <span v-if="refsWarning(view)" class="ref-warning">
          <AppIcon name="warning" :size="12" />
          {{ refsWarning(view) }} 条引用提示
        </span>
        <span v-else-if="view.refs.length" class="ref-count">
          <AppIcon name="link" :size="12" />
          {{ view.refs.length }} 条引用
        </span>
        <span class="confidence-value" :class="{ 'is-low': view.confidence < 90 }">
          {{ view.confidence }}<small>%</small>
        </span>
        <AppIcon v-if="view.group.locked" name="lock" :size="13" class="lock-mark" />
      </div>
    </div>

    <div class="group-pair">
      <div class="pair-side pair-side-zh">
        <template v-if="view.zh.length">
          <button
            v-for="heading in view.zh"
            :key="heading.id"
            class="heading-line"
            :class="{ 'is-active': selectedHeadingId === heading.id }"
            :style="headingLevelStyle(heading)"
            @click.stop="$emit('selectHeading', heading.id)"
          >
            <span class="level-guide"></span>
            <span class="heading-number" :class="`is-${heading.numberMode}`">
              {{ heading.displayNumber }}
            </span>
            <span class="heading-main">
              <span class="heading-title-row">
                <strong>{{ heading.title }}</strong>
                <span v-if="heading.duplicateCount > 1" class="duplicate-tag">同文异号</span>
                <span class="number-mode">{{ heading.numberMode === 'auto' ? '自动' : heading.numberMode === 'manual' ? '手动' : '无' }}</span>
              </span>
              <span class="heading-body">{{ heading.body }}</span>
            </span>
            <span class="heading-tools">
              <span class="level-label">H{{ heading.level }}</span>
              <span
                v-if="heading.inGroupCount > 1"
                class="split-button"
                title="从当前组拆出"
                @click.stop="$emit('splitHeading', heading.id)"
              >
                <AppIcon name="unlink" :size="13" />
              </span>
            </span>
          </button>
        </template>
        <div v-else class="missing-slot">
          <span class="missing-icon"><AppIcon name="plus" :size="15" /></span>
          <span>
            <strong>缺少中文原文</strong>
            <small>可从其他组拖入或重连</small>
          </span>
        </div>
      </div>

      <div class="pair-connector" :class="{ 'is-split': view.zh.length > 1 || view.en.length > 1 }">
        <span class="connector-line"></span>
        <span class="connector-node">
          <AppIcon :name="view.zh.length && view.en.length ? 'link' : 'warning'" :size="14" />
        </span>
        <span class="connector-line"></span>
        <small v-if="view.zh.length > 1 || view.en.length > 1">{{ view.zh.length }}:{{ view.en.length }}</small>
      </div>

      <div class="pair-side pair-side-en">
        <template v-if="view.en.length">
          <button
            v-for="heading in view.en"
            :key="heading.id"
            class="heading-line"
            :class="{ 'is-active': selectedHeadingId === heading.id }"
            :style="headingLevelStyle(heading)"
            @click.stop="$emit('selectHeading', heading.id)"
          >
            <span class="level-guide"></span>
            <span class="heading-number" :class="`is-${heading.numberMode}`">
              {{ heading.displayNumber }}
            </span>
            <span class="heading-main">
              <span class="heading-title-row">
                <strong>{{ heading.title }}</strong>
                <span v-if="heading.duplicateCount > 1" class="duplicate-tag">同文异号</span>
                <span class="number-mode">{{ heading.numberMode === 'auto' ? '自动' : heading.numberMode === 'manual' ? '手动' : '无' }}</span>
              </span>
              <span class="heading-body">{{ heading.body }}</span>
            </span>
            <span class="heading-tools">
              <span class="level-label">H{{ heading.level }}</span>
              <span
                v-if="heading.inGroupCount > 1"
                class="split-button"
                title="从当前组拆出"
                @click.stop="$emit('splitHeading', heading.id)"
              >
                <AppIcon name="unlink" :size="13" />
              </span>
            </span>
          </button>
        </template>
        <div v-else class="missing-slot">
          <span class="missing-icon"><AppIcon name="plus" :size="15" /></span>
          <span>
            <strong>英文译稿缺项</strong>
            <small>目录和交叉引用已标记</small>
          </span>
        </div>
      </div>
    </div>

    <div v-if="view.group.note" class="group-note">
      <AppIcon :name="view.status === 'missing-en' ? 'warning' : 'info'" :size="13" />
      <span>{{ view.group.note }}</span>
    </div>
  </article>
</template>
