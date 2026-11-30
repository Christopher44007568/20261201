<script setup lang="ts">
import { computed, ref, toRaw, watch } from 'vue'
import {
  Archive,
  BookOpenCheck,
  ChevronRight,
  CircleDot,
  DatabaseZap,
  FileCheck2,
  FolderSearch,
  GitCommitHorizontal,
  Import,
  Link2,
  PackageCheck,
  RotateCcw,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-vue-next'
import WorkbenchView from './views/WorkbenchView.vue'
import EvidenceLibraryView from './views/EvidenceLibraryView.vue'
import TimelineView from './views/TimelineView.vue'
import IssuesView from './views/IssuesView.vue'
import PackageView from './views/PackageView.vue'
import ImportModal from './components/ImportModal.vue'
import ExportModal from './components/ExportModal.vue'
import LinkEvidenceModal from './components/LinkEvidenceModal.vue'
import NewFactModal from './components/NewFactModal.vue'
import { seedAuditTrail, seedCase, seedEvidence, seedFacts } from './data/seed'
import { analyzeWorkspace, fingerprintEvidence } from './lib/evidence'
import { createId } from './lib/id'
import { buildEvidencePackage, downloadPackage } from './lib/package'
import type {
  AuditEvent,
  Evidence,
  Fact,
  ImportedEvidenceInput,
} from './lib/types'

type ViewKey = 'workbench' | 'evidence' | 'timeline' | 'issues' | 'package'

interface PersistedState {
  facts: Fact[]
  evidence: Evidence[]
  auditTrail: AuditEvent[]
  tombstones: Record<string, Pick<Evidence, 'citation' | 'title'>>
}

interface ToastState {
  message: string
  undoId?: string
}

const STORAGE_KEY = 'evidence-desk-workspace-v1'

function loadPersisted(): PersistedState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PersistedState
    if (!Array.isArray(parsed.facts) || !Array.isArray(parsed.evidence)) return null
    return parsed
  } catch {
    return null
  }
}

const persisted = loadPersisted()
const facts = ref<Fact[]>(
  persisted?.facts?.length ? persisted.facts : structuredClone(seedFacts),
)
const evidence = ref<Evidence[]>(
  persisted?.evidence?.length ? persisted.evidence : structuredClone(seedEvidence),
)
const auditTrail = ref<AuditEvent[]>(
  persisted?.auditTrail?.length ? persisted.auditTrail : structuredClone(seedAuditTrail),
)
const tombstones = ref<Record<string, Pick<Evidence, 'citation' | 'title'>>>(
  persisted?.tombstones ?? {},
)

const activeView = ref<ViewKey>('workbench')
const activeFactId = ref(facts.value[0]?.id ?? '')
const importOpen = ref(false)
const exportOpen = ref(false)
const linkFactId = ref<string | null>(null)
const newFactOpen = ref(false)
const toast = ref<ToastState | null>(null)
let toastTimer: number | undefined
let lastDeleted: Evidence | null = null

const navItems: Array<{ key: ViewKey; label: string; icon: typeof CircleDot }> = [
  { key: 'workbench', label: '事实工作台', icon: BookOpenCheck },
  { key: 'evidence', label: '证据台账', icon: FolderSearch },
  { key: 'timeline', label: '时间线视图', icon: GitCommitHorizontal },
  { key: 'issues', label: '问题清单', icon: TriangleAlert },
  { key: 'package', label: '复审证据包', icon: PackageCheck },
]

const viewLabels: Record<ViewKey, string> = {
  workbench: '事实工作台',
  evidence: '证据台账',
  timeline: '时间线视图',
  issues: '问题清单',
  package: '复审证据包',
}

const analysis = computed(() => analyzeWorkspace(facts.value, evidence.value))
const evidenceById = computed(
  () => new Map(evidence.value.map((item) => [item.id, item])),
)
const duplicateIds = computed(() =>
  analysis.value.duplicateGroups.flat().map((item) => item.id),
)
const selectedFact = computed(() =>
  facts.value.find((fact) => fact.id === activeFactId.value),
)
const linkFact = computed(() =>
  facts.value.find((fact) => fact.id === linkFactId.value),
)
const readyCount = computed(
  () => Object.values(analysis.value.factStates).filter((state) => state.key === 'ready').length,
)
const exportBundle = computed(() =>
  buildEvidencePackage({
    caseTitle: seedCase.title,
    caseCode: seedCase.caseCode,
    editor: seedCase.editor,
    facts: facts.value,
    evidence: evidence.value,
    issues: analysis.value.issues,
    factStates: analysis.value.factStates,
    auditTrail: auditTrail.value,
    uiEvidenceCount: evidence.value.length,
  }),
)

watch(
  [facts, evidence, auditTrail, tombstones],
  () => {
    const snapshot: PersistedState = {
      facts: facts.value,
      evidence: evidence.value,
      auditTrail: auditTrail.value,
      tombstones: tombstones.value,
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot))
  },
  { deep: true },
)

function showToast(message: string, undoId?: string) {
  window.clearTimeout(toastTimer)
  toast.value = { message, undoId }
  toastTimer = window.setTimeout(() => {
    toast.value = null
    lastDeleted = null
  }, 6500)
}

function addAudit(action: string, detail: string) {
  auditTrail.value = [
    {
      id: createId('audit'),
      at: new Date().toISOString(),
      action,
      detail,
    },
    ...auditTrail.value,
  ].slice(0, 40)
}

function navigate(view: ViewKey) {
  activeView.value = view
}

function selectFact(id: string) {
  activeFactId.value = id
  activeView.value = 'workbench'
}

function focusIssueFact(factId: string | undefined) {
  if (factId) {
    activeFactId.value = factId
    activeView.value = 'workbench'
    return
  }
  activeView.value = 'evidence'
}

function handleImport(items: ImportedEvidenceInput[]) {
  const retiredCitations = Object.values(tombstones.value).map((item) => item.citation)
  let counter = [...evidence.value.map((item) => item.citation), ...retiredCitations].reduce((max, citation) => {
    const numeric = Number(citation.replace(/\D/g, ''))
    return Number.isFinite(numeric) ? Math.max(max, numeric) : max
  }, 0)
  const imported = items.map<Evidence>((item) => {
    counter += 1
    return {
      ...item,
      id: createId('ev'),
      citation: `E${String(counter).padStart(2, '0')}`,
      importedAt: new Date().toISOString(),
      fingerprint: fingerprintEvidence(item),
    }
  })
  evidence.value = [...evidence.value, ...imported]
  addAudit(
    '导入本地材料',
    `从本地导入 ${imported.length} 条证据：${imported.map((item) => item.citation).join('、')}。`,
  )
  importOpen.value = false
  showToast(`已导入 ${imported.length} 条证据，并分配 ${imported[0]?.citation}–${imported.at(-1)?.citation} 引用编号`)
}

function deleteEvidence(item: Evidence) {
  const affected = facts.value.filter((fact) => fact.evidenceIds.includes(item.id))
  evidence.value = evidence.value.filter((entry) => entry.id !== item.id)
  tombstones.value = {
    ...tombstones.value,
    [item.id]: { citation: item.citation, title: item.title },
  }
  lastDeleted = structuredClone(toRaw(item))
  addAudit(
    '删除证据',
    `删除 ${item.citation}“${item.title}”；${affected.length} 个关联事实已同步标记为失效。`,
  )
  showToast(
    affected.length
      ? `已删除 ${item.citation}，${affected.length} 个关联事实已同步失效`
      : `已删除 ${item.citation}`,
    item.id,
  )
}

function undoDelete() {
  if (!lastDeleted) return
  const restored = lastDeleted
  evidence.value = [...evidence.value, restored]
  const nextTombstones = { ...tombstones.value }
  delete nextTombstones[restored.id]
  tombstones.value = nextTombstones
  lastDeleted = null
  toast.value = null
  addAudit('撤销删除', `恢复 ${restored.citation}“${restored.title}”及其引用。`)
  showToast(`已恢复 ${restored.citation}，关联事实状态已重新计算`)
}

function saveLinks(evidenceIds: string[]) {
  if (!linkFact.value) return
  const fact = linkFact.value
  const previousCount = fact.evidenceIds.length
  facts.value = facts.value.map((item) =>
    item.id === fact.id ? { ...item, evidenceIds } : item,
  )
  linkFactId.value = null
  addAudit(
    '调整证据关联',
    `${fact.code} 的引用由 ${previousCount} 条调整为 ${evidenceIds.length} 条。`,
  )
  showToast(`${fact.code} 已关联 ${evidenceIds.length} 条证据`)
}

function createFact(fact: Omit<Fact, 'id' | 'code'>) {
  const highest = facts.value.reduce((max, item) => {
    const numeric = Number(item.code.replace(/\D/g, ''))
    return Number.isFinite(numeric) ? Math.max(max, numeric) : max
  }, 0)
  const created: Fact = {
    ...fact,
    id: createId('fact'),
    code: `F${String(highest + 1).padStart(2, '0')}`,
  }
  facts.value = [...facts.value, created]
  activeFactId.value = created.id
  newFactOpen.value = false
  addAudit('新增事实节点', `创建 ${created.code}“${created.title}”。`)
  showToast(`${created.code} 已创建，可继续关联证据`)
}

function openExport() {
  exportOpen.value = true
}

function downloadBundle() {
  const exportEvent: AuditEvent = {
    id: createId('audit'),
    at: new Date().toISOString(),
    action: '导出复审证据包',
    detail: `导出 ${evidence.value.length} 条证据、${facts.value.length} 个事实节点与 ${analysis.value.issues.length} 条问题。`,
  }
  auditTrail.value = [exportEvent, ...auditTrail.value]
  const bundle = buildEvidencePackage({
    caseTitle: seedCase.title,
    caseCode: seedCase.caseCode,
    editor: seedCase.editor,
    facts: facts.value,
    evidence: evidence.value,
    issues: analysis.value.issues,
    factStates: analysis.value.factStates,
    auditTrail: auditTrail.value,
    uiEvidenceCount: evidence.value.length,
  })
  downloadPackage(bundle)
  exportOpen.value = false
  showToast(`证据包 ${bundle.packageId} 已生成，文件清单与引用编号核对一致`)
}

function resetDemo() {
  if (!window.confirm('恢复示例数据会清除当前本地修改，是否继续？')) return
  facts.value = structuredClone(seedFacts)
  evidence.value = structuredClone(seedEvidence)
  auditTrail.value = structuredClone(seedAuditTrail)
  tombstones.value = {}
  activeFactId.value = facts.value[0]?.id ?? ''
  activeView.value = 'workbench'
  showToast('已恢复示例核查台')
}
</script>

<template>
  <div class="app-shell">
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-mark"><Link2 :size="23" /></div>
        <div>
          <strong>证链</strong>
          <span>EVIDENCE DESK</span>
        </div>
      </div>

      <button class="case-switcher" type="button">
        <div class="case-avatar">城</div>
        <div>
          <small>当前核查案</small>
          <strong>{{ seedCase.title }}</strong>
          <span>{{ seedCase.caseCode }} · 本地案卷</span>
        </div>
        <ChevronRight :size="17" />
      </button>

      <nav class="side-nav" aria-label="主要导航">
        <p class="nav-group-label">核查空间</p>
        <button
          v-for="item in navItems"
          :key="item.key"
          type="button"
          :class="{ active: activeView === item.key }"
          @click="navigate(item.key)"
        >
          <component :is="item.icon" :size="18" />
          <span>{{ item.label }}</span>
          <em v-if="item.key === 'issues' && analysis.issues.length" class="nav-count">
            {{ analysis.issues.length }}
          </em>
          <em v-else-if="item.key === 'evidence'" class="nav-count neutral">
            {{ evidence.length }}
          </em>
        </button>
      </nav>

      <div class="sidebar-spacer" />

      <div class="local-mode-card">
        <div class="local-mode-icon"><ShieldCheck :size="18" /></div>
        <div>
          <strong>本地核查模式</strong>
          <span>无账号 · 无云端 · 无 API</span>
        </div>
        <i />
      </div>

      <div class="sidebar-foot">
        <div class="editor-avatar">林</div>
        <div class="editor-meta">
          <strong>{{ seedCase.editor }}</strong>
          <span>事实核查编辑</span>
        </div>
        <button class="icon-button ghost" type="button" title="恢复示例数据" @click="resetDemo">
          <RotateCcw :size="16" />
        </button>
      </div>
    </aside>

    <div class="app-main">
      <header class="topbar">
        <div class="breadcrumb">
          <Archive :size="16" />
          <span>核查项目</span>
          <span class="crumb-separator">/</span>
          <strong>{{ viewLabels[activeView] }}</strong>
        </div>
        <div class="topbar-actions">
          <span class="save-state"><DatabaseZap :size="15" />已保存至本机</span>
          <button class="button secondary compact" type="button" @click="importOpen = true">
            <Import :size="16" />
            导入材料
          </button>
          <button class="button primary compact" type="button" @click="openExport">
            <FileCheck2 :size="16" />
            导出证据包
          </button>
        </div>
      </header>

      <main class="workspace">
        <WorkbenchView
          v-if="activeView === 'workbench'"
          :facts="facts"
          :evidence="evidence"
          :analysis="analysis"
          :selected-id="activeFactId"
          :tombstones="tombstones"
          :ready-count="readyCount"
          @select="selectFact"
          @link="linkFactId = $event"
          @delete-evidence="deleteEvidence"
          @create-fact="newFactOpen = true"
          @open-import="importOpen = true"
        />
        <EvidenceLibraryView
          v-else-if="activeView === 'evidence'"
          :facts="facts"
          :evidence="evidence"
          :analysis="analysis"
          :tombstones="tombstones"
          @delete-evidence="deleteEvidence"
          @open-import="importOpen = true"
          @select-fact="selectFact"
        />
        <TimelineView
          v-else-if="activeView === 'timeline'"
          :facts="facts"
          :evidence="evidence"
          :analysis="analysis"
          @select-fact="selectFact"
        />
        <IssuesView
          v-else-if="activeView === 'issues'"
          :facts="facts"
          :evidence="evidence"
          :analysis="analysis"
          @focus-fact="focusIssueFact"
        />
        <PackageView
          v-else
          :bundle="exportBundle"
          :analysis="analysis"
          :facts="facts"
          :evidence="evidence"
          @open-export="openExport"
          @focus-fact="focusIssueFact"
        />
      </main>
    </div>
  </div>

  <ImportModal
    v-if="importOpen"
    @close="importOpen = false"
    @confirm="handleImport"
  />
  <ExportModal
    v-if="exportOpen"
    :bundle="exportBundle"
    @close="exportOpen = false"
    @download="downloadBundle"
  />
  <LinkEvidenceModal
    v-if="linkFact"
    :fact="linkFact"
    :evidence="evidence"
    :duplicate-ids="duplicateIds"
    @close="linkFactId = null"
    @save="saveLinks"
  />
  <NewFactModal
    v-if="newFactOpen"
    :evidence="evidence"
    :duplicate-ids="duplicateIds"
    @close="newFactOpen = false"
    @create="createFact"
  />

  <Transition name="toast">
    <div v-if="toast" class="toast-message" role="status">
      <CircleDot :size="16" />
      <span>{{ toast.message }}</span>
      <button v-if="toast.undoId" type="button" @click="undoDelete">撤销</button>
    </div>
  </Transition>
</template>
