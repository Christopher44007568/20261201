<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Copy,
  Link2Off,
  ShieldAlert,
  SlidersHorizontal,
  Unlink,
} from 'lucide-vue-next'
import type { WorkspaceAnalysis } from '../lib/evidence'
import type { Evidence, Fact, Issue, IssueType } from '../lib/types'

const props = defineProps<{
  facts: Fact[]
  evidence: Evidence[]
  analysis: WorkspaceAnalysis
}>()

const emit = defineEmits<{
  focusFact: [id: string | undefined]
}>()

const filter = ref<'all' | IssueType>('all')
const evidenceById = computed(
  () => new Map(props.evidence.map((item) => [item.id, item])),
)
const issueTypes: Array<{
  key: IssueType
  label: string
  description: string
  icon: typeof Clock3
}> = [
  { key: 'timeline', label: '时间线冲突', description: '日期口径不一致', icon: Clock3 },
  { key: 'duplicate', label: '重复证据', description: '内容指纹相同', icon: Copy },
  { key: 'missing', label: '缺失引用', description: '事实无有效来源', icon: Link2Off },
  { key: 'orphan', label: '未关联证据', description: '证据未被事实引用', icon: Unlink },
]
const filteredIssues = computed(() =>
  filter.value === 'all'
    ? props.analysis.issues
    : props.analysis.issues.filter((issue) => issue.type === filter.value),
)
const issueCounts = computed(() => props.analysis.issueCounts)
const factCode = (id: string) => props.facts.find((fact) => fact.id === id)?.code ?? '—'

function citationSummary(issue: Issue): string {
  const citations = issue.evidenceIds
    .map((id) => evidenceById.value.get(id)?.citation)
    .filter(Boolean)
  return citations.length ? citations.join('、') : '无有效引用'
}

function primaryAction(issue: Issue): string {
  if (issue.type === 'orphan') return '查看证据台账'
  if (issue.type === 'duplicate') return '定位关联事实'
  return '打开核验单'
}
</script>

<template>
  <div class="page-stack">
    <section class="page-heading issues-heading">
      <div>
        <div class="eyebrow-row">
          <span class="live-dot" />
          <span>REVIEW QUEUE / 自动检查</span>
        </div>
        <h1>问题清单</h1>
        <p>依据当前事实与证据关联实时计算。删除、改链或导入材料后，问题会立即重新归并。</p>
      </div>
      <div class="queue-status">
        <span class="queue-pulse">{{ analysis.issues.length }}</span>
        <div>
          <strong>{{ analysis.issues.length ? '项待核问题' : '当前无待核问题' }}</strong>
          <span>基于 {{ facts.length }} 个事实 · {{ evidence.length }} 条证据</span>
        </div>
      </div>
    </section>

    <section class="issue-type-grid">
      <button
        v-for="type in issueTypes"
        :key="type.key"
        class="issue-type-card"
        :class="[`type-${type.key}`, { active: filter === type.key }]"
        type="button"
        @click="filter = filter === type.key ? 'all' : type.key"
      >
        <span class="issue-type-icon"><component :is="type.icon" :size="20" /></span>
        <div>
          <span>{{ type.label }}</span>
          <small>{{ type.description }}</small>
        </div>
        <strong>{{ issueCounts[type.key] }}</strong>
      </button>
    </section>

    <div class="issues-layout">
      <section class="issue-list-panel">
        <div class="issue-list-head">
          <div>
            <p class="eyebrow">ISSUES</p>
            <h2>{{ filter === 'all' ? '全部问题' : issueTypes.find((item) => item.key === filter)?.label }}</h2>
          </div>
          <button
            v-if="filter !== 'all'"
            class="button secondary compact"
            type="button"
            @click="filter = 'all'"
          >
            <SlidersHorizontal :size="15" />显示全部
          </button>
          <span v-else class="issue-total">{{ filteredIssues.length }} 条</span>
        </div>

        <div v-if="filteredIssues.length" class="issue-list">
          <article v-for="(issue, index) in filteredIssues" :key="issue.id" class="issue-row">
            <span class="issue-order">{{ String(index + 1).padStart(2, '0') }}</span>
            <span class="issue-severity" :class="`severity-${issue.type}`">
              <Clock3 v-if="issue.type === 'timeline'" :size="16" />
              <Copy v-else-if="issue.type === 'duplicate'" :size="16" />
              <Link2Off v-else-if="issue.type === 'missing'" :size="16" />
              <Unlink v-else :size="16" />
            </span>
            <div class="issue-copy">
              <div class="issue-title-line">
                <span class="issue-label" :class="`label-${issue.type}`">{{ issue.label }}</span>
                <strong>{{ issue.title }}</strong>
              </div>
              <p>{{ issue.detail }}</p>
              <div class="issue-references">
                <span v-for="factId in issue.factIds" :key="factId" class="reference-pill fact">
                  {{ factCode(factId) }}
                </span>
                <span class="reference-pill evidence">{{ citationSummary(issue) }}</span>
              </div>
            </div>
            <button class="issue-action" type="button" @click="emit('focusFact', issue.factIds[0])">
              {{ primaryAction(issue) }}
              <ArrowRight :size="14" />
            </button>
          </article>
        </div>
        <div v-else class="empty-state issue-empty">
          <CheckCircle2 :size="30" />
          <strong>这一类问题已经清空</strong>
          <p>切换其他分类继续核对，或回到事实工作台。</p>
          <button class="button secondary compact" type="button" @click="filter = 'all'">查看全部问题</button>
        </div>
      </section>

      <aside class="issue-guidance">
        <div class="guidance-card dark">
          <span class="panel-eyebrow">REVIEW NOTE</span>
          <ShieldAlert :size="28" />
          <h3>先处理失效，再处理冲突</h3>
          <p>
            失效引用意味着事实已经失去来源支撑；时间冲突与重复证据则需要在复核意见中写明取舍依据。
          </p>
          <div class="priority-list">
            <span><i>1</i>缺失 / 失效引用</span>
            <span><i>2</i>时间线冲突</span>
            <span><i>3</i>重复证据</span>
            <span><i>4</i>未关联证据</span>
          </div>
        </div>
        <div class="guidance-card">
          <span class="panel-eyebrow">自动检测范围</span>
          <ul>
            <li>事实事件日期与证据记录日期相差 ≥ 1 天</li>
            <li>标题、来源和摘要归一化后完全一致</li>
            <li>事实没有有效引用，或引用已被删除</li>
            <li>证据已入库但没有任何事实挂接</li>
          </ul>
        </div>
      </aside>
    </div>
  </div>
</template>
