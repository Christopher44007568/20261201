<script setup lang="ts">
import { computed } from "vue";
import {
  ChevronRight,
  FileText,
  LockKeyhole,
  MessageSquareText,
  Tags,
} from "lucide-vue-next";
import type {
  OpinionGroup,
  ReviewAnnotation,
  ReviewDocument,
  Reviewer,
} from "../types";

const props = defineProps<{
  document: ReviewDocument;
  reviewers: Reviewer[];
  annotations: ReviewAnnotation[];
  groups: OpinionGroup[];
  activeTag: string;
}>();

const emit = defineEmits<{
  jumpSection: [sectionId: string];
  toggleTag: [tag: string];
}>();

const sectionCounts = computed(() =>
  props.document.sections.map((section) => ({
    ...section,
    paragraphs: props.document.paragraphs.filter(
      (paragraph) => paragraph.sectionId === section.id,
    ).length,
    notes: props.annotations.filter(
      (annotation) =>
        annotation.paragraphId &&
        props.document.paragraphs.find(
          (paragraph) =>
            paragraph.id === annotation.paragraphId &&
            paragraph.sectionId === section.id,
        ),
    ).length,
  })),
);

const reviewerCounts = computed(() =>
  props.reviewers.map((reviewer) => ({
    ...reviewer,
    count: props.annotations.filter(
      (annotation) => annotation.reviewerId === reviewer.id,
    ).length,
  })),
);

const tagCounts = computed(() => {
  const counts = new Map<string, number>();
  props.annotations.forEach((annotation) => {
    annotation.tags.forEach((tag) => {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    });
  });
  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, 8)
    .map(([tag, count]) => ({ tag, count }));
});

const anchored = computed(
  () =>
    props.annotations.filter(
      (annotation) => annotation.anchorStatus !== "invalid",
    ).length,
);

const progress = computed(() =>
  Math.round((anchored.value / Math.max(props.annotations.length, 1)) * 100),
);
</script>

<template>
  <aside class="workspace-sidebar">
    <div class="sidebar-scroll">
      <section class="sidebar-section">
        <div class="sidebar-label">
          <span><FileText :size="14" /> 文档结构</span>
          <span>{{ document.sections.length }} 节</span>
        </div>
        <nav class="outline-nav" aria-label="文档结构">
          <button
            v-for="section in sectionCounts"
            :key="section.id"
            type="button"
            class="outline-item"
            @click="emit('jumpSection', section.id)"
          >
            <span class="outline-number">{{ section.number }}</span>
            <span class="outline-title">{{ section.title }}</span>
            <span class="outline-count">{{ section.notes }}</span>
            <ChevronRight class="outline-arrow" :size="13" />
          </button>
        </nav>
      </section>

      <section class="sidebar-section reviewer-section">
        <div class="sidebar-label">
          <span>审稿人</span>
          <span>{{ reviewers.length }} 位</span>
        </div>
        <div class="reviewer-list">
          <div
            v-for="reviewer in reviewerCounts"
            :key="reviewer.id"
            class="reviewer-item"
          >
            <span
              class="reviewer-avatar"
              :style="{ background: reviewer.tint, color: reviewer.color }"
            >
              {{ reviewer.initials }}
            </span>
            <span class="reviewer-copy">
              <strong>{{ reviewer.name }}</strong>
              <small>{{ reviewer.role }}</small>
            </span>
            <span class="reviewer-count">{{ reviewer.count }}</span>
          </div>
        </div>
      </section>

      <section class="sidebar-section">
        <div class="sidebar-label">
          <span><Tags :size="14" /> 主题标签</span>
          <span>筛选</span>
        </div>
        <div class="tag-filter-list">
          <button
            v-for="item in tagCounts"
            :key="item.tag"
            type="button"
            class="tag-filter"
            :class="{ active: activeTag === item.tag }"
            @click="emit('toggleTag', item.tag)"
          >
            <span># {{ item.tag }}</span>
            <b>{{ item.count }}</b>
          </button>
        </div>
      </section>

      <section class="anchor-health">
        <div class="health-head">
          <span><MessageSquareText :size="15" /> 锚点健康度</span>
          <strong>{{ progress }}%</strong>
        </div>
        <div class="health-track">
          <span :style="{ width: `${progress}%` }" />
        </div>
        <p>
          {{ anchored }} / {{ annotations.length }} 条批注可在正文定位，
          {{ annotations.length - anchored }} 条待复核
        </p>
      </section>
    </div>

    <div class="sidebar-footer">
      <LockKeyhole :size="14" />
      <div>
        <strong>本地工作区</strong>
        <span>数据仅保存在此浏览器</span>
      </div>
      <i class="status-dot" />
    </div>
  </aside>
</template>
