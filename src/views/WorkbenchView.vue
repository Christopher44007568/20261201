<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  FileAudio,
  FileText,
  Link2,
  MapPin,
  Paperclip,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  TriangleAlert,
} from 'lucide-vue-next'
import FactCard from '../components/FactCard.vue'
import StatusPill from '../components/StatusPill.vue'
import { formatDate } from '../lib/evidence'
import type { WorkspaceAnalysis } from '../lib/evidence'
import type { Evidence, Fact, FactStateKey, Issue } from '../lib/types'

const props = defineProps<{
  facts: Fact[]
  evidence: Evidence[]
  analysis: WorkspaceAnalysis
  selectedId: string
  tombstones: Record<string, Pick<Evidence, 'citation' | 'title'>>
  readyCount: number
}>()

const emit = defineEmits<{
  select: [id: string]
  link: [id: string]
  deleteEvidence: [item: Evidence]
  createFact: []
  openImport: []
}>()

const query = ref('')
const filter = ref<'all' | FactStateKey>('all')

const evidenceById = computed(
  () => new Map(props.evidence.map((item) => [item.id, item])),
)
const selectedFact = computed(() =>
  props.facts.find((fact) => fact.id === props.selectedId),
)
const selectedState = computed(
  () => props.analysis.factStates[props.selectedId],
)
const filteredFacts = computed(() => {
  const needle = query.value.trim().toLowerCase()
  return props.facts.filter((fact) => {
    const matchesFilter =
      filter.value === 'all' || props.analysis.factStates[fact.id]?.key === filter.value
    const matchesQuery =
      !needle ||
      fact.title.toLowerCase().includes(needle) ||
      fact.statement.toLowerCase().includes(needle) ||
      fact.code.toLowerCase().includes(needle)
    return matchesFilter && matchesQuery
  })
})
const selectedEvidence = computed(() =>
  selectedFact.value
    ? selectedFact.value.evidenceIds
        .map((id) => evidenceById.value.get(id))
        .filter((item): item is Evidence => Boolean(item))
    : [],
)
const staleRefs = computed(() =>
  selectedFact.value
    ? selectedFact.value.evidenceIds
        .filter((id) => !evidenceById.value.has(id))
        .map((id, index) => ({ id, index, tombstone: props.tombstones[id] }))
    : [],
)
const linkedIssues = computed<Issue[]>(() =>
  selectedFact.value
    ? props.analysis.issues.filter((issue) => issue.factIds.includes(selectedFact.value!.id))
    : [],
)
const missingCount = computed(
  () =>
    props.facts.filter((fact) => props.analysis.factStates[fact.id]?.key === 'missing')
      .length,
)
const invalidCount = computed(
  () =>
    props.facts.filter((fact) => props.analysis.factStates[fact.id]?.key === 'invalid')
      .length,
)

const filterOptions = computed(() => [
  { key: 'all' as const, label: '全部', count: props.facts.length },
  {
    key: 'review' as const,
    label: '待核',
    count: Object.values(props.analysis.factStates).filter((state) => state.key === 'review').length,
  },
  { key: 'missing' as const, label: '缺引用', count: missingCount.value },
  { key: 'invalid' as const, label: '失效', count: invalidCount.value },
])

const kindIcons = {
  interview: FileAudio,
  record: FileText,
  attachment: Paperclip,
}
</script>

<template>
  <div class="page-stack">
    <section class="case-hero">
      <div class="case-hero-copy">
        <div class="eyebrow-row">
          <span class="live-dot" />
          <span>FACT CHECK / {{ facts.length }} NODES</span>
          <span class="soft-divider" />
          <span>最后编辑：刚刚</span>
        </div>
        <h1>{{ facts.length ? '城北旧改项目补偿方案争议' : '新建核查项目' }}</h1>
        <p>
          将采访纪要、公开记录与附件清单归拢为一条可追溯的证据链。每个事实节点都要有来源，每个判断都要能回看。
        </p>
      </div>
      <div class="case-stamp">
        <span>CASE</span>
        <strong>2603</strong>
        <small>本地案卷</small>
      </div>
    </section>

    <section class="metric-strip">
      <article class="metric-card">
        <span class="metric-label"><Link2 :size="16" />事实节点</span>
        <div><strong>{{ facts.length }}</strong><small>条</small></div>
        <p>{{ missingCount ? `${missingCount} 条缺少引用` : '证据引用齐备' }}</p>
      </article>
      <article class="metric-card">
        <span class="metric-label"><Paperclip :size="16" />证据台账</span>
        <div><strong>{{ evidence.length }}</strong><small>条</small></div>
        <p>{{ evidence.length }} 个文件条目已登记</p>
      </article>
      <article class="metric-card warning">
        <span class="metric-label"><TriangleAlert :size="16" />待核问题</span>
        <div><strong>{{ analysis.issues.length }}</strong><small>项</small></div>
        <p>{{ analysis.issueCounts.timeline }} 时间冲突 · {{ analysis.issueCounts.duplicate }} 重复</p>
      </article>
      <article class="metric-card success">
        <span class="metric-label"><CheckCircle2 :size="16" />复审就绪</span>
        <div><strong>{{ readyCount }}</strong><small>/ {{ facts.length }}</small></div>
        <p>事实与引用均可追溯</p>
      </article>
    </section>

    <div v-if="invalidCount" class="workspace-alert">
      <ShieldAlert :size="20" />
      <div>
        <strong>{{ invalidCount }} 个事实节点已同步失效</strong>
        <p>关联证据被移除，引用位仍保留在事实核验单中，等待重新关联或撤回。</p>
      </div>
      <button type="button" @click="filter = 'invalid'">查看失效节点 <ArrowRight :size="15" /></button>
    </div>

    <section class="workbench-grid">
      <div class="fact-column">
        <div class="section-toolbar">
          <div>
            <p class="eyebrow">FACT NODES</p>
            <h2>事实节点 <span>{{ filteredFacts.length }}</span></h2>
          </div>
          <button class="button secondary compact" type="button" @click="emit('createFact')">
            <Plus :size="16" />
            新增事实
          </button>
        </div>

        <div class="list-tools">
          <label class="search-field">
            <Search :size="16" />
            <input v-model="query" type="search" placeholder="搜索事实、编号或陈述" />
          </label>
          <div class="filter-segment">
            <button
              v-for="option in filterOptions"
              :key="option.key"
              type="button"
              :class="{ active: filter === option.key }"
              @click="filter = option.key"
            >
              {{ option.label }}<span>{{ option.count }}</span>
            </button>
          </div>
        </div>

        <div class="fact-list">
          <FactCard
            v-for="fact in filteredFacts"
            :key="fact.id"
            :fact="fact"
            :state="analysis.factStates[fact.id]"
            :evidence-by-id="evidenceById"
            :selected="fact.id === selectedId"
            @select="emit('select', $event)"
          />
          <div v-if="filteredFacts.length === 0" class="empty-state">
            <Search :size="24" />
            <strong>没有匹配的事实节点</strong>
            <p>尝试清除搜索词或切换筛选条件。</p>
          </div>
        </div>
      </div>

      <aside v-if="selectedFact && selectedState" class="verification-sheet">
        <div class="sheet-topbar">
          <span class="sheet-kicker">VERIFICATION SHEET</span>
          <StatusPill :state="selectedState.key" />
        </div>

        <div class="sheet-heading">
          <span class="fact-code large">{{ selectedFact.code }}</span>
          <h2>{{ selectedFact.title }}</h2>
          <blockquote>{{ selectedFact.statement }}</blockquote>
        </div>

        <div class="sheet-meta-grid">
          <div>
            <span><CalendarDays :size="14" />事件日期</span>
            <strong>{{ formatDate(selectedFact.eventDate) }}</strong>
          </div>
          <div>
            <span><MapPin :size="14" />地点 / 机构</span>
            <strong>{{ selectedFact.location }}</strong>
          </div>
          <div>
            <span><Sparkles :size="14" />事实类别</span>
            <strong>{{ selectedFact.category }}</strong>
          </div>
          <div>
            <span><Link2 :size="14" />引用状态</span>
            <strong>{{ selectedEvidence.length }} 有效 / {{ staleRefs.length }} 失效</strong>
          </div>
        </div>

        <div v-if="selectedState.key === 'invalid'" class="sheet-warning destructive">
          <ShieldAlert :size="19" />
          <div>
            <strong>关联证据已被删除，本事实当前失效</strong>
            <p>失效引用不会被写入导出包的文件清单；请重新关联或撤回事实。</p>
          </div>
        </div>
        <div
          v-else-if="linkedIssues.length"
          class="sheet-warning"
        >
          <TriangleAlert :size="19" />
          <div>
            <strong>{{ linkedIssues[0].title }}</strong>
            <p>{{ linkedIssues[0].detail }}</p>
          </div>
        </div>

        <div class="sheet-section-head">
          <div>
            <span>证据链</span>
            <small>{{ selectedFact.evidenceIds.length }} 个引用位</small>
          </div>
          <button type="button" @click="emit('link', selectedFact.id)">
            <Link2 :size="14" />
            调整关联
          </button>
        </div>

        <div class="evidence-stack">
          <article
            v-for="item in selectedEvidence"
            :key="item.id"
            class="evidence-card"
            :class="{
              conflict: selectedState.conflictEvidenceIds.includes(item.id),
              duplicate: selectedState.duplicateEvidenceIds.includes(item.id),
            }"
          >
            <div class="evidence-card-head">
              <span class="citation-badge">{{ item.citation }}</span>
              <span class="evidence-kind">
                <component :is="kindIcons[item.kind]" :size="14" />
                {{ item.kind === 'interview' ? '采访纪要' : item.kind === 'record' ? '公开记录' : '附件清单' }}
              </span>
              <span v-if="selectedState.conflictEvidenceIds.includes(item.id)" class="flag-amber">日期冲突</span>
              <span v-if="selectedState.duplicateEvidenceIds.includes(item.id)" class="flag-amber">重复存档</span>
              <button
                class="icon-button evidence-delete"
                type="button"
                title="删除证据"
                @click.stop="emit('deleteEvidence', item)"
              >
                <Trash2 :size="15" />
              </button>
            </div>
            <h4>{{ item.title }}</h4>
            <p class="evidence-excerpt">“{{ item.excerpt }}”</p>
            <div class="evidence-foot">
              <span>{{ item.source }}</span>
              <span>{{ formatDate(item.statedDate) }}</span>
            </div>
          </article>

          <article v-for="ref in staleRefs" :key="ref.id" class="evidence-card stale-card">
            <div class="evidence-card-head">
              <span class="citation-badge stale">{{ ref.tombstone?.citation ?? '—' }}</span>
              <span class="evidence-kind">已删除引用</span>
              <span class="flag-red">引用失效</span>
            </div>
            <h4>{{ ref.tombstone?.title ?? '原证据记录' }}</h4>
            <p class="evidence-excerpt">
              证据已从台账移除，但 {{ selectedFact.code }} 的引用位仍然保留。重新关联前，该事实不可复审。
            </p>
          </article>

          <div v-if="selectedFact.evidenceIds.length === 0" class="evidence-empty">
            <Paperclip :size="22" />
            <strong>还没有关联证据</strong>
            <p>先导入本地材料，再将可靠来源挂接到这个事实节点。</p>
            <div>
              <button class="button primary compact" type="button" @click="emit('openImport')">导入材料</button>
              <button class="button secondary compact" type="button" @click="emit('link', selectedFact.id)">关联已有证据</button>
            </div>
          </div>
        </div>

        <div class="editor-note">
          <span>编辑备注</span>
          <p>{{ selectedFact.editorNote || '暂无备注。' }}</p>
        </div>
      </aside>
    </section>
  </div>
</template>
