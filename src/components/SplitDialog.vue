<script setup lang="ts">
import { computed, ref } from "vue";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Scissors,
  ShieldCheck,
  X,
} from "lucide-vue-next";
import ModalShell from "./ModalShell.vue";
import { statusLabel } from "../domain";
import type { OpinionGroup, SplitInput } from "../types";

const props = defineProps<{
  group: OpinionGroup;
}>();

const emit = defineEmits<{
  close: [];
  confirm: [input: SplitInput];
}>();

const selectedIds = ref<string[]>(
  props.group.members.slice(1).map((member) => member.annotationId),
);
const title = ref(`${props.group.title} · 独立意见`);
const summary = ref("");

const selectedMembers = computed(() =>
  props.group.members.filter((member) =>
    selectedIds.value.includes(member.annotationId),
  ),
);
const remainingMembers = computed(() =>
  props.group.members.filter(
    (member) => !selectedIds.value.includes(member.annotationId),
  ),
);
const conservationOk = computed(
  () =>
    selectedMembers.value.length > 0 &&
    remainingMembers.value.length > 0 &&
    selectedMembers.value.length + remainingMembers.value.length ===
      props.group.members.length,
);

function toggleMember(annotationId: string) {
  if (selectedIds.value.includes(annotationId)) {
    selectedIds.value = selectedIds.value.filter((id) => id !== annotationId);
  } else {
    selectedIds.value = [...selectedIds.value, annotationId];
  }
}

function confirm() {
  if (!conservationOk.value) return;
  emit("confirm", {
    groupId: props.group.id,
    memberIds: selectedIds.value,
    title: title.value.trim() || `${props.group.title} · 拆分项`,
    summary: summary.value.trim(),
  });
}
</script>

<template>
  <ModalShell
    title="拆分意见组"
    eyebrow="SPLIT DECISION"
    subtitle="选择要移入新组的来源。拆分后两个组都至少保留一条意见，成员总数不会变化。"
    width="720px"
    @close="emit('close')"
  >
    <div class="split-conservation">
      <div>
        <strong>{{ remainingMembers.length }}</strong>
        <span>留在原组</span>
      </div>
      <span class="conservation-plus">+</span>
      <div>
        <strong>{{ selectedMembers.length }}</strong>
        <span>移入新组</span>
      </div>
      <span class="conservation-equals">=</span>
      <div class="conservation-total">
        <strong>{{ group.members.length }}</strong>
        <span>来源总数不变</span>
      </div>
      <span class="conservation-check" :class="{ ok: conservationOk }">
        <ShieldCheck v-if="conservationOk" :size="14" />
        <AlertTriangle v-else :size="14" />
        {{ conservationOk ? "成员守恒" : "请至少拆分一条并保留一条" }}
      </span>
    </div>

    <div class="split-member-list">
      <button
        v-for="member in group.members"
        :key="member.annotationId"
        type="button"
        class="split-member"
        :class="{ picked: selectedIds.includes(member.annotationId) }"
        @click="toggleMember(member.annotationId)"
      >
        <span class="select-box" :class="{ checked: selectedIds.includes(member.annotationId) }">
          <span>
            <Check v-if="selectedIds.includes(member.annotationId)" :size="11" />
          </span>
        </span>
        <span
          class="mini-avatar"
          :style="{ color: member.reviewerColor, background: `${member.reviewerColor}16` }"
        >
          {{ member.reviewerInitials }}
        </span>
        <span class="split-member-copy">
          <strong>
            {{ member.reviewerName }}
            <i v-if="member.anchorStatus !== 'active'" :class="member.anchorStatus">
              {{ statusLabel(member.anchorStatus) }}
            </i>
          </strong>
          <span>{{ member.comment }}</span>
          <small>「{{ member.quote }}」</small>
        </span>
        <span class="split-destination">
          {{ selectedIds.includes(member.annotationId) ? "新组" : "原组" }}
        </span>
      </button>
    </div>

    <div class="split-preview">
      <div class="split-preview-side">
        <span class="preview-label">原组保留</span>
        <strong>{{ group.title }}</strong>
        <span>{{ remainingMembers.length }} 条来源</span>
      </div>
      <ArrowRight :size="17" />
      <div class="split-preview-side new">
        <span class="preview-label">新意见组</span>
        <input v-model="title" type="text" maxlength="60" aria-label="新组标题" />
        <span>{{ selectedMembers.length }} 条来源</span>
      </div>
    </div>

    <label class="field full split-summary">
      <span>新组摘要 <em>可选</em></span>
      <textarea
        v-model="summary"
        rows="2"
        placeholder="说明这组意见的共同问题或处理方式"
      />
    </label>

    <div class="preserve-note compact">
      <ShieldCheck :size="16" />
      <div>
        <strong>不会删除任何来源</strong>
        <span>原组快照会归档，拆分决定进入操作记录并可撤销。</span>
      </div>
    </div>

    <template #footer>
      <button class="button button-ghost" type="button" @click="emit('close')">
        <X :size="15" />
        取消
      </button>
      <button
        class="button button-primary"
        type="button"
        :disabled="!conservationOk"
        @click="confirm"
      >
        <Scissors :size="15" />
        拆分为 2 组
      </button>
    </template>
  </ModalShell>
</template>
