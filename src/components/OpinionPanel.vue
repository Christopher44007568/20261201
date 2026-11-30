<script setup lang="ts">
import { computed, ref } from "vue";
import {
  AlertTriangle,
  Check,
  Filter,
  GitMerge,
  Layers3,
  Search,
  Sparkles,
  X,
} from "lucide-vue-next";
import OpinionGroupCard from "./OpinionGroupCard.vue";
import { overlapMap } from "../domain";
import type { OpinionGroup, ReviewAnnotation } from "../types";

const props = defineProps<{
  groups: OpinionGroup[];
  annotations: ReviewAnnotation[];
  selectedGroupIds: string[];
  activeGroupId: string | null;
  activeTag: string;
}>();

const emit = defineEmits<{
  select: [groupId: string];
  toggleSelection: [groupId: string];
  selectAll: [groupIds: string[]];
  clearSelection: [];
  merge: [groupIds: string[]];
  split: [groupId: string];
  move: [groupId: string, direction: -1 | 1];
  focus: [groupId: string];
  clearTag: [];
}>();

type FilterMode = "all" | "unmerged" | "merged" | "review";

const filterMode = ref<FilterMode>("all");
const search = ref("");

const filterOptions = computed(() => [
  { id: "all" as const, label: "全部", count: props.groups.length },
  {
    id: "unmerged" as const,
    label: "未合并",
    count: props.groups.filter((group) => group.members.length === 1).length,
  },
  {
    id: "merged" as const,
    label: "已合并",
    count: props.groups.filter((group) => group.members.length > 1).length,
  },
  {
    id: "review" as const,
    label: "需复核",
    count: props.groups.filter((group) =>
      group.members.some((member) => member.anchorStatus !== "active"),
    ).length,
  },
]);

const overlapIds = computed(() => {
  const map = overlapMap(props.annotations);
  const ids = new Set<string>();
  map.forEach((others, annotationId) => {
    if (others.length) ids.add(annotationId);
  });
  return ids;
});

const overlappingGroups = computed(
  () =>
    props.groups.filter((group) =>
      group.members.some((member) => overlapIds.value.has(member.annotationId)),
    ).length,
);

const invalidGroups = computed(
  () =>
    props.groups.filter((group) =>
      group.members.some((member) => member.anchorStatus === "invalid"),
    ).length,
);

const filteredGroups = computed(() =>
  props.groups
    .filter((group) => {
      if (props.activeTag && !group.tags.includes(props.activeTag)) return false;
      if (filterMode.value === "unmerged" && group.members.length !== 1)
        return false;
      if (filterMode.value === "merged" && group.members.length === 1)
        return false;
      if (
        filterMode.value === "review" &&
        group.members.every((member) => member.anchorStatus === "active")
      ) {
        return false;
      }
      const keyword = search.value.trim().toLowerCase();
      if (!keyword) return true;
      return [
        group.title,
        group.summary,
        ...group.tags,
        ...group.members.flatMap((member) => [
          member.comment,
          member.quote,
          member.reviewerName,
        ]),
      ].some((value) => value.toLowerCase().includes(keyword));
    })
    .sort((left, right) => left.order - right.order),
);

const selectedGroups = computed(() =>
  props.groups.filter((group) => props.selectedGroupIds.includes(group.id)),
);

const allFilteredSelected = computed(
  () =>
    filteredGroups.value.length > 0 &&
    filteredGroups.value.every((group) =>
      props.selectedGroupIds.includes(group.id),
    ),
);

function toggleFilteredSelection() {
  if (allFilteredSelected.value) {
    emit("clearSelection");
  } else {
    emit(
      "selectAll",
      filteredGroups.value.map((group) => group.id),
    );
  }
}

function handleMove(groupId: string, direction: -1 | 1) {
  emit("move", groupId, direction);
}
</script>

<template>
  <aside class="opinion-panel">
    <header class="opinion-head">
      <div class="panel-title-row">
        <div>
          <p class="eyebrow">REVIEW SYNTHESIS</p>
          <h2>审稿意见 <span>{{ groups.length }} 组</span></h2>
        </div>
        <span class="panel-caption">按主题归并</span>
      </div>
      <p class="panel-intro">
        {{ annotations.length }} 条原表述已纳入 {{ groups.length }} 个意见组，
        合并与拆分均保留来源。
      </p>

      <div class="metric-strip">
        <div>
          <strong>{{ annotations.length }}</strong>
          <span>审稿来源</span>
        </div>
        <div>
          <strong>{{ overlappingGroups }}</strong>
          <span>重叠主题</span>
        </div>
        <div>
          <strong>{{ groups.filter((group) => group.members.length > 1).length }}</strong>
          <span>已合并组</span>
        </div>
        <div :class="{ danger: invalidGroups }">
          <strong>{{ invalidGroups }}</strong>
          <span>待复核组</span>
        </div>
      </div>

      <div class="panel-search">
        <Search :size="15" />
        <input v-model="search" type="search" placeholder="搜索意见、审稿人或标签" />
        <kbd>⌘ K</kbd>
      </div>

      <div class="filter-row">
        <button
          v-for="option in filterOptions"
          :key="option.id"
          type="button"
          class="filter-pill"
          :class="{ active: filterMode === option.id }"
          @click="filterMode = option.id"
        >
          {{ option.label }}
          <span>{{ option.count }}</span>
        </button>
        <button class="filter-icon" type="button" title="当前按手动顺序排列">
          <Filter :size="14" />
        </button>
      </div>

      <div class="bulk-row">
        <button type="button" class="bulk-select" @click="toggleFilteredSelection">
          <span class="select-box small" :class="{ checked: allFilteredSelected }">
            <span />
          </span>
          {{ allFilteredSelected ? "取消全选" : "全选当前视图" }}
        </button>
        <span v-if="selectedGroupIds.length" class="selected-count">
          已选 {{ selectedGroupIds.length }} 组
        </span>
        <span v-else class="selection-hint">勾选多组后可合并</span>
      </div>

      <button
        v-if="activeTag"
        class="active-tag-filter"
        type="button"
        @click="emit('clearTag')"
      >
        <span># {{ activeTag }}</span>
        <X :size="12" />
      </button>
    </header>

    <div class="opinion-list">
      <OpinionGroupCard
        v-for="(group, index) in filteredGroups"
        :key="group.id"
        :group="group"
        :index="index"
        :total="filteredGroups.length"
        :selected="selectedGroupIds.includes(group.id)"
        :active="activeGroupId === group.id"
        @select="emit('select', $event)"
        @toggle-selection="emit('toggleSelection', $event)"
        @split="emit('split', $event)"
        @move="handleMove"
        @focus="emit('focus', $event)"
      />

      <div v-if="!filteredGroups.length" class="opinion-empty">
        <Layers3 :size="28" />
        <strong>当前视图没有意见组</strong>
        <p>尝试清除标签筛选或搜索关键词。</p>
        <button
          class="button button-small"
          type="button"
          @click="search = ''; filterMode = 'all'; emit('clearTag')"
        >
          查看全部
        </button>
      </div>

      <div class="list-tail">
        <Check :size="13" />
        列表顺序与导出顺序一致
      </div>
    </div>

    <Transition name="slide-up">
      <div v-if="selectedGroups.length" class="merge-dock">
        <div class="merge-dock-copy">
          <div class="merge-icon"><GitMerge :size="17" /></div>
          <div>
            <strong>{{ selectedGroups.length }} 个意见组</strong>
            <span>
              {{ selectedGroups.reduce((sum, group) => sum + group.members.length, 0) }}
              条来源将被保留
            </span>
          </div>
        </div>
        <button class="text-button muted" type="button" @click="emit('clearSelection')">
          清空
        </button>
        <button
          class="button button-primary compact"
          type="button"
          :disabled="selectedGroups.length < 2"
          @click="emit('merge', selectedGroupIds)"
        >
          <Sparkles :size="14" />
          合并所选
        </button>
      </div>
    </Transition>

    <div v-if="invalidGroups" class="panel-alert">
      <AlertTriangle :size="13" />
      {{ invalidGroups }} 个意见组包含失效引用，原表述仍完整保留
    </div>
  </aside>
</template>
