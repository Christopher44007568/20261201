<script setup lang="ts">
import { CalendarDays, MapPin, Paperclip } from 'lucide-vue-next'
import StatusPill from './StatusPill.vue'
import { formatDate } from '../lib/evidence'
import type { Evidence, Fact, FactState } from '../lib/types'

defineProps<{
  fact: Fact
  state: FactState
  evidenceById: Map<string, Evidence>
  selected: boolean
}>()

defineEmits<{
  select: [id: string]
}>()
</script>

<template>
  <article
    class="fact-card"
    :class="[`fact-${state.key}`, { selected }]"
    tabindex="0"
    @click="$emit('select', fact.id)"
    @keydown.enter="$emit('select', fact.id)"
  >
    <div class="fact-card-top">
      <span class="fact-code">{{ fact.code }}</span>
      <StatusPill :state="state.key" />
    </div>
    <h3>{{ fact.title }}</h3>
    <p class="fact-statement">{{ fact.statement }}</p>
    <div class="fact-meta">
      <span><CalendarDays :size="14" />{{ formatDate(fact.eventDate) }}</span>
      <span><MapPin :size="14" />{{ fact.location }}</span>
      <span class="category-chip">{{ fact.category }}</span>
    </div>
    <div class="fact-references">
      <Paperclip :size="14" />
      <template v-for="evidenceId in fact.evidenceIds" :key="evidenceId">
        <span
          v-if="evidenceById.get(evidenceId)"
          class="citation-chip"
          :class="{ duplicate: state.duplicateEvidenceIds.includes(evidenceId) }"
        >
          {{ evidenceById.get(evidenceId)?.citation }}
        </span>
        <span v-else class="citation-chip stale">引用失效</span>
      </template>
      <span v-if="fact.evidenceIds.length === 0" class="citation-empty">暂无引用</span>
      <span v-if="state.key !== 'ready'" class="fact-state-hint">{{ state.detail }}</span>
    </div>
  </article>
</template>
