<script setup lang="ts">
import { computed } from 'vue'
import {
  ArrowRight,
  CalendarRange,
  CircleDot,
  Clock3,
  GitCommitHorizontal,
  Link2,
  MapPin,
  TriangleAlert,
} from 'lucide-vue-next'
import StatusPill from '../components/StatusPill.vue'
import { formatDate, formatShortDate, parseDay } from '../lib/evidence'
import type { WorkspaceAnalysis } from '../lib/evidence'
import type { Evidence, Fact } from '../lib/types'

const props = defineProps<{
  facts: Fact[]
  evidence: Evidence[]
  analysis: WorkspaceAnalysis
}>()

const emit = defineEmits<{
  selectFact: [id: string]
}>()

const evidenceById = computed(
  () => new Map(props.evidence.map((item) => [item.id, item])),
)
const sortedFacts = computed(() =>
  [...props.facts].sort(
    (left, right) => (parseDay(left.eventDate) ?? 0) - (parseDay(right.eventDate) ?? 0),
  ),
)
const conflictIssues = computed(() =>
  props.analysis.issues.filter((issue) => issue.type === 'timeline'),
)
const timelineRange = computed(() => {
  const dates = sortedFacts.value
    .map((fact) => parseDay(fact.eventDate))
    .filter((value): value is number => value !== null)
  if (dates.length === 0) return { days: 0, start: '', end: '' }
  const days = Math.round((Math.max(...dates) - Math.min(...dates)) / 86_400_000)
  return {
    days: days + 1,
    start: sortedFacts.value[0]?.eventDate ?? '',
    end: sortedFacts.value.at(-1)?.eventDate ?? '',
  }
})
const conflictIds = computed(
  () => new Set(conflictIssues.value.flatMap((issue) => issue.factIds)),
)

function citationsFor(fact: Fact): Array<{ citation: string; valid: boolean }> {
  return fact.evidenceIds.map((id) => ({
    citation: evidenceById.value.get(id)?.citation ?? '失效',
    valid: evidenceById.value.has(id),
  }))
}
</script>

<template>
  <div class="page-stack">
    <section class="page-heading">
      <div>
        <div class="eyebrow-row">
          <span class="live-dot" />
          <span>CHRONOLOGY / 事实时间线</span>
        </div>
        <h1>时间线视图</h1>
        <p>按事实节点的事件日期排列，并直接标出证据记录与事实口径之间的时间差。</p>
      </div>
      <div class="timeline-range-chip">
        <CalendarRange :size="18" />
        <div>
          <span>{{ formatShortDate(timelineRange.start) }} — {{ formatShortDate(timelineRange.end) }}</span>
          <strong>{{ timelineRange.days }} 天核查跨度</strong>
        </div>
      </div>
    </section>

    <div class="timeline-layout">
      <section class="timeline-panel">
        <div class="timeline-legend">
          <span><i class="dot ready" />可复审</span>
          <span><i class="dot review" />待核</span>
          <span><i class="dot missing" />缺引用</span>
          <span><i class="dot invalid" />失效</span>
          <em><GitCommitHorizontal :size="15" />{{ facts.length }} 个节点</em>
        </div>

        <div class="timeline-track">
          <article
            v-for="(fact, index) in sortedFacts"
            :key="fact.id"
            class="timeline-entry"
            :class="{ conflict: conflictIds.has(fact.id) }"
          >
            <div class="timeline-date">
              <strong>{{ formatShortDate(fact.eventDate).replace('.', '/') }}</strong>
              <span>{{ fact.eventDate.slice(0, 4) }}</span>
            </div>
            <div class="timeline-rail">
              <span class="timeline-dot" :class="`dot-${analysis.factStates[fact.id]?.key}`">
                {{ String(index + 1).padStart(2, '0') }}
              </span>
            </div>
            <button class="timeline-card" type="button" @click="emit('selectFact', fact.id)">
              <div class="timeline-card-top">
                <span class="fact-code">{{ fact.code }}</span>
                <StatusPill :state="analysis.factStates[fact.id]?.key ?? 'missing'" />
                <span class="timeline-category">{{ fact.category }}</span>
              </div>
              <h3>{{ fact.title }}</h3>
              <p>{{ fact.statement }}</p>
              <div class="timeline-card-foot">
                <span><MapPin :size="13" />{{ fact.location }}</span>
                <span class="timeline-citations">
                  <Link2 :size="13" />
                  <em
                    v-for="citation in citationsFor(fact)"
                    :key="`${fact.id}-${citation.citation}`"
                    :class="{ stale: !citation.valid }"
                  >
                    {{ citation.citation }}
                  </em>
                  <em v-if="fact.evidenceIds.length === 0" class="stale">无引用</em>
                </span>
                <span class="timeline-open">查看核验单 <ArrowRight :size="13" /></span>
              </div>
            </button>
          </article>
          <div v-if="sortedFacts.length === 0" class="empty-state">
            <Clock3 :size="24" />
            <strong>时间线尚无节点</strong>
            <p>创建事实节点并填写事件日期后会自动出现在这里。</p>
          </div>
        </div>
      </section>

      <aside class="timeline-aside">
        <div class="aside-panel">
          <div class="aside-title">
            <TriangleAlert :size="17" />
            <div>
              <strong>时间线冲突</strong>
              <span>{{ conflictIssues.length }} 处待核对</span>
            </div>
          </div>
          <div v-if="conflictIssues.length" class="conflict-list">
            <button
              v-for="issue in conflictIssues"
              :key="issue.id"
              type="button"
              @click="emit('selectFact', issue.factIds[0])"
            >
              <span class="conflict-marker"><Clock3 :size="15" /></span>
              <div>
                <strong>{{ issue.title }}</strong>
                <p>{{ issue.detail }}</p>
              </div>
              <ArrowRight :size="15" />
            </button>
          </div>
          <div v-else class="aside-empty">
            <CircleDot :size="18" />
            <p>事实日期与证据记录一致。</p>
          </div>
        </div>

        <div class="aside-panel timeline-method">
          <span class="panel-eyebrow">核对口径</span>
          <h3>日期差异如何计算？</h3>
          <p>
            系统将事实节点的事件日期与所关联证据的“记录日期”逐条比较。相差 1 天及以上时标记为时间线冲突。
          </p>
          <div class="method-formula">
            <span>事实日期</span>
            <i>−</i>
            <span>证据日期</span>
            <i>≥</i>
            <strong>1 天</strong>
          </div>
        </div>
      </aside>
    </div>
  </div>
</template>
