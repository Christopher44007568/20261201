<script setup lang="ts">
import { computed } from 'vue'
import type { AlignedArticle } from '../types'
import { useReviewStore, isResolved } from '../store/reviewStore'
import FragmentCard from './FragmentCard.vue'

const props = defineProps<{
  article: AlignedArticle
}>()

const store = useReviewStore()

const activeFragments = computed(() =>
  props.article.fragments
    .filter((fragment) => fragment.transition === store.state.activeTransition)
    .sort((a, b) => a.sid.localeCompare(b.sid))
)

const activeUnresolved = computed(() =>
  activeFragments.value.filter(
    (fragment) => !isResolved(fragment.sid, fragment.transition)
  ).length
)

const versionLabels = computed(() =>
  store.state.versions.map((version) => version.label)
)
</script>

<template>
  <article class="article-card" :data-number="article.number">
    <div class="article-head">
      <h2>{{ article.number }}</h2>
      <span v-if="article.versions.some((version) => version.title)" class="muted">
        {{ article.versions.find((version) => version.title)?.title }}
      </span>
      <span class="spacer"></span>
      <span v-if="activeUnresolved" class="badge del">
        待处理 {{ activeUnresolved }} 项
      </span>
      <span v-else-if="activeFragments.length" class="badge add">本跃迁已处理完</span>
    </div>

    <div class="version-grid">
      <div
        v-for="(version, slot) in article.versions"
        :key="slot"
        class="version-cell"
        :class="{ missing: !version.exists }"
      >
        <h3>{{ versionLabels[slot] ?? `V${slot + 1}` }}</h3>
        <template v-if="version.exists">
          <p
            v-for="segment in version.segments"
            :key="segment.sid"
            class="segment"
            :title="`sid: ${segment.sid}`"
          >
            {{ segment.text }}
          </p>
        </template>
        <p v-else class="hint">本版本不存在该条款</p>
      </div>
    </div>

    <div v-if="activeFragments.length">
      <h3 style="font-size: 14px; margin: 12px 0 8px">红线变更片段</h3>
      <FragmentCard
        v-for="fragment in activeFragments"
        :key="`${fragment.sid}-${fragment.transition}-${fragment.kind}`"
        :fragment="fragment"
      />
    </div>
    <p v-else class="hint">该版本跃迁中此条款无变化。</p>
  </article>
</template>
