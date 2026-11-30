<script setup lang="ts">
import { computed, ref } from "vue";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  GitMerge,
  LocateFixed,
  MapPin,
  Quote,
  Scissors,
} from "lucide-vue-next";
import { formatDateTime, stateGroupStatus, statusLabel } from "../domain";
import type { OpinionGroup } from "../types";

const props = defineProps<{
  group: OpinionGroup;
  index: number;
  total: number;
  selected: boolean;
  active: boolean;
}>();

const emit = defineEmits<{
  select: [groupId: string];
  toggleSelection: [groupId: string];
  focus: [groupId: string];
  split: [groupId: string];
  move: [groupId: string, direction: -1 | 1];
}>();

const detailsOpen = ref(false);
const stats = computed(() => stateGroupStatus(props.group));
const visibleMembers = computed(() =>
  detailsOpen.value ? props.group.members : props.group.members.slice(0, 2),
);
const hiddenCount = computed(() =>
  Math.max(0, props.group.members.length - 2),
);
</script>

<template>
  <article
    class="opinion-card"
    :class="{
      selected: props.selected,
      active: props.active,
      'has-invalid': stats.invalid,
    }"
    :data-group-id="props.group.id"
    @click="emit('select', props.group.id)"
  >
    <div class="card-topline">
      <button
        class="select-box"
        :class="{ checked: props.selected }"
        type="button"
        :aria-label="props.selected ? '取消选择意见组' : '选择意见组以合并'"
        @click.stop="emit('toggleSelection', props.group.id)"
      >
        <span />
      </button>
      <span class="card-order">{{ String(props.index + 1).padStart(2, "0") }}</span>
      <span v-if="stats.merged" class="card-badge merged">
        <GitMerge :size="12" />
        已合并
      </span>
      <span v-else class="card-badge single">未合并</span>
      <span v-if="stats.invalid" class="card-badge invalid">
        <AlertTriangle :size="11" />
        {{ stats.invalid }} 失效
      </span>
      <span v-if="stats.relocated" class="card-badge relocated">
        <MapPin :size="11" />
        {{ stats.relocated }} 重定位
      </span>
      <div class="card-sort">
        <button
          class="icon-button tiny"
          type="button"
          title="上移意见组"
          :disabled="props.index === 0"
          @click.stop="emit('move', props.group.id, -1)"
        >
          <ArrowUp :size="13" />
        </button>
        <button
          class="icon-button tiny"
          type="button"
          title="下移意见组"
          :disabled="props.index === props.total - 1"
          @click.stop="emit('move', props.group.id, 1)"
        >
          <ArrowDown :size="13" />
        </button>
      </div>
    </div>

    <h3>{{ props.group.title }}</h3>
    <p class="card-summary">{{ props.group.summary }}</p>

    <div class="card-tags">
      <span v-for="tag in props.group.tags" :key="tag"># {{ tag }}</span>
    </div>

    <div class="source-stack">
      <article
        v-for="member in visibleMembers"
        :key="member.annotationId"
        class="source-item"
        :class="`state-${member.anchorStatus}`"
      >
        <header>
          <span
            class="source-avatar"
            :style="{ background: `${member.reviewerColor}18`, color: member.reviewerColor }"
          >
            {{ member.reviewerInitials }}
          </span>
          <strong>{{ member.reviewerName }}</strong>
          <span class="source-origin">{{ member.sourceGroupTitle }}</span>
          <span
            v-if="member.anchorStatus !== 'active'"
            class="source-state"
            :class="member.anchorStatus"
          >
            {{ statusLabel(member.anchorStatus) }}
          </span>
        </header>
        <p class="source-comment">{{ member.comment }}</p>
        <p class="source-quote">
          <Quote :size="11" />
          {{ member.quote || "未提供引用文本" }}
        </p>
        <p v-if="member.anchorNote" class="source-note">
          {{ member.anchorNote }}
        </p>
      </article>
    </div>

    <button
      v-if="hiddenCount"
      class="show-more-sources"
      type="button"
      @click.stop="detailsOpen = !detailsOpen"
    >
      <ChevronDown :size="14" :class="{ flipped: detailsOpen }" />
      {{ detailsOpen ? "收起来源表述" : `展开全部 ${group.members.length} 条来源` }}
    </button>

    <footer class="card-footer">
      <div class="card-provenance">
        <span>{{ group.members.length }} 条来源</span>
        <template v-if="group.mergeInfo">
          <i />
          <span>{{ formatDateTime(group.mergeInfo.mergedAt) }} 合并</span>
        </template>
      </div>
      <div class="card-actions">
        <button
          class="card-action"
          type="button"
          title="在正文中定位"
          @click.stop="emit('focus', group.id)"
        >
          <LocateFixed :size="13" />
          定位
        </button>
        <button
          class="card-action"
          type="button"
          :disabled="group.members.length < 2"
          title="拆分意见组"
          @click.stop="emit('split', group.id)"
        >
          <Scissors :size="13" />
          拆分
        </button>
      </div>
    </footer>
  </article>
</template>
