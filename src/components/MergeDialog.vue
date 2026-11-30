<script setup lang="ts">
import { computed, ref } from "vue";
import {
  AlertTriangle,
  ArrowRight,
  GitMerge,
  Quote,
  ShieldCheck,
  X,
} from "lucide-vue-next";
import ModalShell from "./ModalShell.vue";
import { statusLabel, unique } from "../domain";
import type { MergeInput, OpinionGroup } from "../types";

const props = defineProps<{
  groups: OpinionGroup[];
}>();

const emit = defineEmits<{
  close: [];
  confirm: [input: MergeInput];
}>();

const commonTags = computed(() => {
  if (!props.groups.length) return [];
  return props.groups
    .map((group) => group.tags)
    .reduce((common, tags) =>
      common.filter((tag) => tags.includes(tag)),
    );
});

const defaultTag =
  commonTags.value[0] ??
  unique(props.groups.flatMap((group) => group.tags)).slice(0, 2).join("、");

const title = ref(
  commonTags.value.length
    ? `关于「${commonTags.value[0]}」的合并意见`
    : `合并意见 · ${props.groups.length} 个来源`,
);
const summary = ref(
  `综合 ${props.groups.reduce((sum, group) => sum + group.members.length, 0)} 条审稿意见：${props.groups.map((group) => group.title).join("；")}。`,
);
const tags = ref(defaultTag);

const totalMembers = computed(() =>
  props.groups.reduce((sum, group) => sum + group.members.length, 0),
);
const invalidCount = computed(() =>
  props.groups.reduce(
    (sum, group) =>
      sum +
      group.members.filter((member) => member.anchorStatus === "invalid").length,
    0,
  ),
);

function confirm() {
  if (!title.value.trim() || props.groups.length < 2) return;
  emit("confirm", {
    groupIds: props.groups.map((group) => group.id),
    title: title.value.trim(),
    summary: summary.value.trim(),
    tags: tags.value
      .split(/[,，、]/)
      .map((tag) => tag.trim())
      .filter(Boolean),
  });
}
</script>

<template>
  <ModalShell
    title="合并意见组"
    eyebrow="MERGE DECISION"
    subtitle="合并只改变意见的组织方式。每位审稿人的原话、所属来源组和锚点状态都会逐条保留。"
    width="760px"
    @close="emit('close')"
  >
    <div class="merge-flow">
      <div class="merge-flow-item">
        <span class="flow-number">{{ groups.length }}</span>
        <span>个意见组</span>
      </div>
      <ArrowRight :size="18" />
      <div class="merge-flow-item highlighted">
        <GitMerge :size="17" />
        <span>1 个合并组</span>
      </div>
      <div class="merge-flow-item">
        <span class="flow-number">{{ totalMembers }}</span>
        <span>条原表述保留</span>
      </div>
    </div>

    <div class="form-grid">
      <label class="field full">
        <span>合并后的意见标题</span>
        <input v-model="title" type="text" maxlength="60" />
      </label>
      <label class="field full">
        <span>综合结论 <em>可选</em></span>
        <textarea v-model="summary" rows="3" maxlength="240" />
      </label>
      <label class="field full">
        <span>主题标签 <em>用逗号分隔</em></span>
        <input v-model="tags" type="text" placeholder="例如：证据强度、结论" />
      </label>
    </div>

    <div class="merge-source-list">
      <div class="source-list-head">
        <span>将保留的来源原表述</span>
        <span>{{ totalMembers }} 条 · {{ groups.length }} 组</span>
      </div>
      <div v-for="group in groups" :key="group.id" class="merge-source-group">
        <div class="merge-source-title">
          <span>{{ group.title }}</span>
          <b>{{ group.members.length }} 条</b>
        </div>
        <div
          v-for="member in group.members"
          :key="member.annotationId"
          class="merge-source-member"
        >
          <span
            class="mini-avatar"
            :style="{ color: member.reviewerColor, background: `${member.reviewerColor}16` }"
          >
            {{ member.reviewerInitials }}
          </span>
          <div>
            <p>
              <strong>{{ member.reviewerName }}</strong>
              <span
                v-if="member.anchorStatus !== 'active'"
                class="inline-state"
                :class="member.anchorStatus"
              >
                {{ statusLabel(member.anchorStatus) }}
              </span>
            </p>
            <span class="member-comment">{{ member.comment }}</span>
            <span class="member-quote">
              <Quote :size="10" />
              {{ member.quote }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <div class="preserve-note">
      <ShieldCheck :size="17" />
      <div>
        <strong>来源快照会自动归档</strong>
        <span>
          合并决定写入操作记录，并保留每个来源组的前后状态；可通过撤销恢复。
        </span>
      </div>
      <span v-if="invalidCount" class="preserve-warning">
        <AlertTriangle :size="12" />
        {{ invalidCount }} 条失效状态随来源保留
      </span>
    </div>

    <template #footer>
      <button class="button button-ghost" type="button" @click="emit('close')">
        <X :size="15" />
        取消
      </button>
      <button
        class="button button-primary"
        type="button"
        :disabled="groups.length < 2 || !title.trim()"
        @click="confirm"
      >
        <GitMerge :size="15" />
        合并 {{ groups.length }} 组
      </button>
    </template>
  </ModalShell>
</template>
