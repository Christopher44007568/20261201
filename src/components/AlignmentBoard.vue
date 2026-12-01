<script setup lang="ts">
import { computed, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import GroupCard from './GroupCard.vue'
import type { GroupView } from '../types'

type BoardFilter = 'all' | 'review' | 'missing' | 'warning'

const props = defineProps<{
  groups: GroupView[]
  selectedGroupId: string | null
  selectedHeadingId: string | null
  mergeSelection: string[]
  pulseGroupId: string | null
  zhCount: number
  enCount: number
  zhFile: string
  enFile: string
}>()

const emit = defineEmits<{
  selectGroup: [groupId: string]
  selectHeading: [headingId: string]
  toggleMerge: [groupId: string]
  clearMerge: []
  merge: []
  splitHeading: [headingId: string]
}>()

const search = ref('')
const filter = ref<BoardFilter>('all')

const filterOptions: Array<{ id: BoardFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'review', label: '待复核' },
  { id: 'missing', label: '翻译缺项' },
  { id: 'warning', label: '引用提示' },
]

const filteredGroups = computed(() => {
  const query = search.value.trim().toLocaleLowerCase()
  return props.groups.filter((view) => {
    const matchesQuery =
      !query ||
      view.zh.some(
        (heading) =>
          heading.title.toLocaleLowerCase().includes(query) ||
          heading.displayNumber.toLocaleLowerCase().includes(query) ||
          heading.body.toLocaleLowerCase().includes(query),
      ) ||
      view.en.some(
        (heading) =>
          heading.title.toLocaleLowerCase().includes(query) ||
          heading.displayNumber.toLocaleLowerCase().includes(query) ||
          heading.body.toLocaleLowerCase().includes(query),
      )
    const matchesFilter =
      filter.value === 'all' ||
      (filter.value === 'review' && view.status === 'review') ||
      (filter.value === 'missing' && (view.status === 'missing-en' || view.status === 'missing-zh')) ||
      (filter.value === 'warning' && view.refs.some((reference) => reference.status !== 'resolved'))
    return matchesQuery && matchesFilter
  })
})

const selectedGroups = computed(() =>
  props.groups.filter((view) => props.mergeSelection.includes(view.group.id)),
)

const canMerge = computed(() => selectedGroups.value.length >= 2)
</script>

<template>
  <section class="alignment-board">
    <div class="board-toolbar">
      <div class="view-heading">
        <div>
          <span class="eyebrow">ALIGNMENT MAP</span>
          <h2>结构对齐 <small>{{ groups.length }} 组</small></h2>
        </div>
      </div>
      <div class="board-controls">
        <label class="search-field">
          <AppIcon name="search" :size="15" />
          <input v-model="search" type="search" placeholder="搜索标题或编号" />
          <kbd>⌘ K</kbd>
        </label>
      </div>
    </div>

    <div class="filter-row">
      <div class="filter-tabs">
        <button
          v-for="option in filterOptions"
          :key="option.id"
          class="filter-tab"
          :class="{ 'is-active': filter === option.id }"
          @click="filter = option.id"
        >
          {{ option.label }}
          <span v-if="option.id === 'review'">{{ groups.filter((group) => group.status === 'review').length }}</span>
          <span v-if="option.id === 'missing'">{{ groups.filter((group) => group.status.startsWith('missing')).length }}</span>
          <span v-if="option.id === 'warning'">{{ groups.filter((group) => group.refs.some((ref) => ref.status !== 'resolved')).length }}</span>
        </button>
      </div>
      <span class="result-count">显示 {{ filteredGroups.length }} / {{ groups.length }}</span>
    </div>

    <Transition name="merge-bar">
      <div v-if="mergeSelection.length" class="merge-action-bar">
        <div>
          <span class="merge-count">{{ mergeSelection.length }}</span>
          <span>
            <strong>{{ canMerge ? '选中的标题组可以重连' : '再选择一个标题组' }}</strong>
            <small>{{ canMerge ? '合并后两侧目录、引用状态会即时更新' : '连续选择两组即可建立一对多关系' }}</small>
          </span>
        </div>
        <div class="merge-bar-actions">
          <button class="text-button" @click="emit('clearMerge')">清除</button>
          <button class="button button-dark button-small" :disabled="!canMerge" @click="emit('merge')">
            <AppIcon name="merge" :size="15" />
            重连为标题组
          </button>
        </div>
      </div>
    </Transition>

    <div class="structure-head">
      <div class="structure-doc">
        <span class="doc-language zh">中</span>
        <div>
          <strong>左侧目录</strong>
          <small>{{ zhFile }} · {{ zhCount }} 个标题</small>
        </div>
        <span class="doc-sync-state"><i></i>同步</span>
      </div>
      <div class="structure-bridge">
        <span>对齐桥</span>
      </div>
      <div class="structure-doc is-en">
        <span class="doc-language en">EN</span>
        <div>
          <strong>右侧目录</strong>
          <small>{{ enFile }} · {{ enCount }} 个标题</small>
        </div>
        <span class="doc-sync-state"><i></i>同步</span>
      </div>
    </div>

    <div class="group-list">
      <GroupCard
        v-for="view in filteredGroups"
        :key="view.group.id"
        :view="view"
        :selected="selectedGroupId === view.group.id"
        :checked="mergeSelection.includes(view.group.id)"
        :selected-heading-id="selectedHeadingId"
        :pulse="pulseGroupId === view.group.id"
        @select-group="emit('selectGroup', view.group.id)"
        @select-heading="emit('selectHeading', $event)"
        @toggle-check="emit('toggleMerge', view.group.id)"
        @split-heading="emit('splitHeading', $event)"
      />

      <div v-if="!filteredGroups.length" class="empty-state">
        <div class="empty-icon"><AppIcon name="search" :size="22" /></div>
        <strong>没有符合条件的标题组</strong>
        <span>调整搜索词或切换筛选条件。</span>
        <button class="text-button" @click="search = ''; filter = 'all'">清除筛选</button>
      </div>
    </div>

    <div class="board-footer">
      <span><i class="legend-dot is-auto"></i>自动编号：{{ groups.flatMap((group) => [...group.zh, ...group.en]).filter((heading) => heading.numberMode === 'auto').length }}</span>
      <span><i class="legend-dot is-manual"></i>手动编号：{{ groups.flatMap((group) => [...group.zh, ...group.en]).filter((heading) => heading.numberMode === 'manual').length }}</span>
      <span>重复正文按编号独立保留</span>
    </div>
  </section>
</template>
