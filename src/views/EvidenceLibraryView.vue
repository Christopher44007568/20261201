<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  ArrowUpRight,
  Check,
  Copy,
  FileAudio,
  FileSearch,
  FileText,
  Import,
  Link2,
  Paperclip,
  Search,
  ShieldCheck,
  Trash2,
  TriangleAlert,
} from 'lucide-vue-next'
import { formatDate } from '../lib/evidence'
import type { WorkspaceAnalysis } from '../lib/evidence'
import type { Evidence, EvidenceKind, Fact } from '../lib/types'

const props = defineProps<{
  facts: Fact[]
  evidence: Evidence[]
  analysis: WorkspaceAnalysis
  tombstones: Record<string, Pick<Evidence, 'citation' | 'title'>>
}>()

const emit = defineEmits<{
  deleteEvidence: [item: Evidence]
  openImport: []
  selectFact: [id: string]
}>()

const query = ref('')
const kindFilter = ref<'all' | EvidenceKind>('all')

const kindLabels: Record<EvidenceKind, string> = {
  interview: '采访纪要',
  record: '公开记录',
  attachment: '附件清单',
}
const kindIcons = {
  interview: FileAudio,
  record: FileText,
  attachment: Paperclip,
}
const duplicateIds = computed(
  () => new Set(props.analysis.duplicateGroups.flat().map((item) => item.id)),
)
const linkedCount = computed(
  () =>
    props.evidence.filter((item) =>
      props.facts.some((fact) => fact.evidenceIds.includes(item.id)),
    ).length,
)
const filtered = computed(() => {
  const needle = query.value.trim().toLowerCase()
  return props.evidence.filter((item) => {
    const matchesKind = kindFilter.value === 'all' || item.kind === kindFilter.value
    const matchesQuery =
      !needle ||
      item.title.toLowerCase().includes(needle) ||
      item.citation.toLowerCase().includes(needle) ||
      item.source.toLowerCase().includes(needle) ||
      item.fileName.toLowerCase().includes(needle)
    return matchesKind && matchesQuery
  })
})
const tombstoneList = computed(() => Object.entries(props.tombstones))

function linkedFacts(item: Evidence): Fact[] {
  return props.facts.filter((fact) => fact.evidenceIds.includes(item.id))
}

function formatSize(bytes: number): string {
  return bytes < 1024 * 1024
    ? `${(bytes / 1024).toFixed(1)} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
</script>

<template>
  <div class="page-stack">
    <section class="page-heading">
      <div>
        <div class="eyebrow-row">
          <span class="live-dot" />
          <span>EVIDENCE LEDGER / 本地台账</span>
        </div>
        <h1>证据台账</h1>
        <p>每个文件对应一个引用编号。删除证据时，所有关联事实会同步显示失效状态，但引用位仍保留以供审计。</p>
      </div>
      <button class="button primary" type="button" @click="emit('openImport')">
        <Import :size="17" />
        导入本地材料
      </button>
    </section>

    <section class="ledger-summary">
      <div class="ledger-big-number">
        <span>已登记证据</span>
        <strong>{{ evidence.length }}</strong>
        <small>个文件条目</small>
      </div>
      <div class="ledger-stat">
        <span class="stat-icon green"><Link2 :size="17" /></span>
        <div><strong>{{ linkedCount }}</strong><small>已挂接事实</small></div>
      </div>
      <div class="ledger-stat">
        <span class="stat-icon amber"><Copy :size="17" /></span>
        <div><strong>{{ analysis.duplicateGroups.length }}</strong><small>组重复证据</small></div>
      </div>
      <div class="ledger-stat">
        <span class="stat-icon slate"><FileSearch :size="17" /></span>
        <div><strong>{{ evidence.length - linkedCount }}</strong><small>条未关联</small></div>
      </div>
      <div class="ledger-check">
        <ShieldCheck :size="18" />
        <div>
          <strong>文件与引用 1:1</strong>
          <span>{{ evidence.length }} 个文件 · {{ evidence.length }} 个编号</span>
        </div>
        <Check :size="16" />
      </div>
    </section>

    <section class="ledger-panel">
      <div class="ledger-toolbar">
        <div>
          <p class="eyebrow">EVIDENCE INDEX</p>
          <h2>全部证据 <span>{{ filtered.length }}</span></h2>
        </div>
        <div class="ledger-tools">
          <label class="search-field">
            <Search :size="16" />
            <input v-model="query" type="search" placeholder="搜索编号、文件或来源" />
          </label>
          <select v-model="kindFilter" class="select-control">
            <option value="all">全部类型</option>
            <option value="interview">采访纪要</option>
            <option value="record">公开记录</option>
            <option value="attachment">附件清单</option>
          </select>
        </div>
      </div>

      <div class="evidence-table-wrap">
        <table class="evidence-table">
          <thead>
            <tr>
              <th>引用</th>
              <th>证据 / 文件</th>
              <th>类型</th>
              <th>来源与日期</th>
              <th>关联事实</th>
              <th>状态</th>
              <th aria-label="操作" />
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="item in filtered"
              :key="item.id"
              :class="{ 'duplicate-row': duplicateIds.has(item.id) }"
            >
              <td>
                <span class="citation-badge">{{ item.citation }}</span>
              </td>
              <td>
                <div class="evidence-title-cell">
                  <component :is="kindIcons[item.kind]" :size="17" />
                  <div>
                    <strong>{{ item.title }}</strong>
                    <span>{{ item.fileName }} · {{ formatSize(item.fileSize) }}</span>
                  </div>
                </div>
              </td>
              <td><span class="kind-chip">{{ kindLabels[item.kind] }}</span></td>
              <td>
                <div class="source-cell">
                  <strong>{{ item.source }}</strong>
                  <span>{{ formatDate(item.statedDate) }}</span>
                </div>
              </td>
              <td>
                <div v-if="linkedFacts(item).length" class="linked-fact-chips">
                  <button
                    v-for="fact in linkedFacts(item)"
                    :key="fact.id"
                    type="button"
                    @click="emit('selectFact', fact.id)"
                  >
                    {{ fact.code }}
                  </button>
                </div>
                <span v-else class="muted-cell">未关联</span>
              </td>
              <td>
                <span v-if="duplicateIds.has(item.id)" class="issue-chip duplicate">
                  <Copy :size="12" />重复
                </span>
                <span v-else-if="linkedFacts(item).length" class="issue-chip ok">
                  <Check :size="12" />已引用
                </span>
                <span v-else class="issue-chip neutral">待关联</span>
              </td>
              <td>
                <div class="table-actions">
                  <button
                    class="icon-button"
                    type="button"
                    title="查看关联事实"
                    :disabled="linkedFacts(item).length === 0"
                    @click="linkedFacts(item)[0] && emit('selectFact', linkedFacts(item)[0].id)"
                  >
                    <ArrowUpRight :size="16" />
                  </button>
                  <button
                    class="icon-button danger"
                    type="button"
                    title="删除证据"
                    @click="emit('deleteEvidence', item)"
                  >
                    <Trash2 :size="16" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
        <div v-if="filtered.length === 0" class="empty-state table-empty">
          <FileSearch :size="25" />
          <strong>没有匹配的证据</strong>
          <p>调整搜索条件，或导入一份新的本地材料。</p>
          <button class="button secondary compact" type="button" @click="emit('openImport')">
            <Import :size="15" />导入材料
          </button>
        </div>
      </div>
    </section>

    <section v-if="tombstoneList.length" class="tombstone-panel">
      <div class="tombstone-head">
        <TriangleAlert :size="18" />
        <div>
          <strong>失效引用记录</strong>
          <span>{{ tombstoneList.length }} 条证据已删除，相关事实保留引用位并显示失效</span>
        </div>
      </div>
      <div class="tombstone-list">
        <span v-for="[id, item] in tombstoneList" :key="id">
          <em>{{ item.citation }}</em>{{ item.title }}
        </span>
      </div>
    </section>
  </div>
</template>
