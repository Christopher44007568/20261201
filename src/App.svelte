<script lang="ts">
  import { onMount } from 'svelte'
  import { CircleCheck, CircleExclamationPoint } from '@lucide/svelte'
  import DecisionModal from './lib/components/DecisionModal.svelte'
  import ImportModal from './lib/components/ImportModal.svelte'
  import OverviewView from './lib/components/OverviewView.svelte'
  import ReviewView from './lib/components/ReviewView.svelte'
  import RulesView from './lib/components/RulesView.svelte'
  import Sidebar from './lib/components/Sidebar.svelte'
  import TopHeader from './lib/components/TopHeader.svelte'
  import { SAMPLE_CODEBOOK } from './lib/codebook'
  import { parseSurveyCsv } from './lib/csv'
  import { inferMissingMarkers, inferUnits } from './lib/inference'
  import { countByRule, DEFAULT_RULES, evaluateIssues } from './lib/rules'
  import type {
    ActivityEntry,
    AppDataSnapshot,
    CellIssue,
    Dataset,
    ManualDecision,
    PendingReview,
    RuleDefinition,
    RuleId,
    ViewName,
  } from './lib/types'
  import {
    applyBatch,
    applyIssueAction,
    removePendingReview,
    type IssueAction,
  } from './lib/workbench'

  interface HistoryItem {
    id: string
    label: string
    at: string
    snapshot: AppDataSnapshot
  }

  interface ToastState {
    message: string
    detail: string
    tone: 'success' | 'warning'
  }

  const sampleFiles = [
    '云南乡村基线_中文.csv',
    'yunnan_baseline_EN.csv',
    'yunnan_baseline_FR.csv',
  ]

  const codebook = SAMPLE_CODEBOOK
  let activeView = $state<ViewName>('overview')
  let datasets = $state<Dataset[]>([])
  let decisions = $state<Record<string, ManualDecision>>({})
  let pendingReviews = $state<PendingReview[]>([])
  let rules = $state<RuleDefinition[]>(DEFAULT_RULES.map((rule) => ({ ...rule })))
  let history = $state<HistoryItem[]>([])
  let activity = $state<ActivityEntry[]>([])
  let importOpen = $state(false)
  let decisionIssue = $state<CellIssue | null>(null)
  let toast = $state<ToastState | null>(null)
  let booting = $state(true)
  let toastTimer: ReturnType<typeof setTimeout> | undefined

  const issues = $derived(evaluateIssues(datasets, codebook, rules, decisions))
  const ruleCounts = $derived(countByRule(issues))
  const conflictCount = $derived(issues.filter((issue) => issue.conflict).length)
  const units = $derived(inferUnits(datasets, codebook))
  const missingMarkers = $derived(inferMissingMarkers(datasets, codebook))

  function uid(prefix: string): string {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  }

  function snapshot(): AppDataSnapshot {
    return $state.snapshot({
      datasets,
      decisions,
      pendingReviews,
      rules,
    }) as AppDataSnapshot
  }

  function applySnapshot(next: AppDataSnapshot) {
    const plain = $state.snapshot(next) as AppDataSnapshot
    datasets = plain.datasets
    decisions = plain.decisions
    pendingReviews = plain.pendingReviews
    if (plain.rules) rules = plain.rules
  }

  function addActivity(
    message: string,
    detail: string,
    tone: ActivityEntry['tone'] = 'neutral',
  ) {
    activity = [
      { id: uid('activity'), message, detail, at: new Date().toISOString(), tone },
      ...activity,
    ].slice(0, 24)
  }

  function recordHistory(label: string) {
    history = [
      ...history,
      {
        id: uid('history'),
        label,
        at: new Date().toISOString(),
        snapshot: snapshot(),
      },
    ].slice(-30)
  }

  function notify(message: string, detail: string, tone: 'success' | 'warning' = 'success') {
    toast = { message, detail, tone }
    if (toastTimer) clearTimeout(toastTimer)
    toastTimer = setTimeout(() => (toast = null), 3200)
  }

  function undo() {
    const item = history.at(-1)
    if (!item) return
    const label = item.label
    applySnapshot(item.snapshot)
    history = history.slice(0, -1)
    decisionIssue = null
    addActivity('已撤销上一步操作', `${label} · 规则命中清单已同步回退`, 'warning')
    notify('已撤销', `${label} 已回退，命中清单同步恢复`, 'warning')
  }

  function makeUniqueDataset(input: Dataset, existing: Dataset[]): Dataset {
    let id = input.id
    let counter = 2
    while (existing.some((dataset) => dataset.id === id)) {
      id = `${input.id}-${counter}`
      counter += 1
    }
    return {
      ...input,
      id,
      rows: input.rows.map((row, index) => ({ ...row, id: `${id}-r${index + 1}` })),
    }
  }

  function appendDatasets(current: Dataset[], incoming: Dataset[]): Dataset[] {
    const next = [...current]
    for (const dataset of incoming) next.push(makeUniqueDataset(dataset, next))
    return next
  }

  async function fetchSamples(): Promise<Dataset[]> {
    return Promise.all(
      sampleFiles.map(async (fileName) => {
        const url = `${import.meta.env.BASE_URL}samples/${encodeURIComponent(fileName)}`
        const response = await fetch(url)
        if (!response.ok) throw new Error(`无法读取本地示例：${fileName}`)
        const text = await response.text()
        return parseSurveyCsv(fileName, text, codebook).dataset
      }),
    )
  }

  async function loadSamples(options: { reset: boolean; record: boolean }) {
    booting = true
    try {
      const loaded = await fetchSamples()
      if (options.record) recordHistory('载入三语示例数据')
      if (options.reset) {
        datasets = loaded
        decisions = {}
        pendingReviews = []
        if (!options.record) history = []
      } else {
        datasets = appendDatasets(datasets, loaded)
      }
      importOpen = false
      activeView = 'overview'
      addActivity(
        '三语示例问卷已载入',
        `${sampleFiles.length} 份 CSV · ${loaded.reduce((sum, item) => sum + item.rows.length, 0)} 条记录`,
        'success',
      )
      notify('示例数据已载入', '中、英、法表头已按代码本完成归一')
    } catch (error) {
      notify('载入失败', error instanceof Error ? error.message : '未知错误', 'warning')
    } finally {
      booting = false
    }
  }

  async function importFiles(files: File[]) {
    try {
      const parsed: Dataset[] = []
      const warnings: string[] = []
      for (const file of files) {
        const text = await file.text()
        const result = parseSurveyCsv(file.name, text, codebook)
        parsed.push(result.dataset)
        warnings.push(...result.warnings)
      }
      recordHistory(`导入 ${files.length} 份 CSV`)
      datasets = appendDatasets(datasets, parsed)
      importOpen = false
      addActivity(
        `已导入 ${parsed.length} 份问卷`,
        `${parsed.reduce((sum, item) => sum + item.rows.length, 0)} 条记录 · ${warnings.length} 条映射提示`,
        'success',
      )
      notify('导入完成', `${parsed.length} 份 CSV 已归一，共 ${parsed.reduce((sum, item) => sum + item.rows.length, 0)} 条记录`)
    } catch (error) {
      notify('CSV 导入失败', error instanceof Error ? error.message : '请检查文件格式', 'warning')
    }
  }

  function moveRule(from: number, to: number) {
    if (to < 0 || to >= rules.length || from === to) return
    recordHistory('调整规则优先级')
    const next = [...rules]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    rules = next
    addActivity(`${moved.name} 调整至优先级 ${to + 1}`, '规则命中清单已按新顺序重新计算')
  }

  function toggleRule(ruleId: RuleId) {
    const rule = rules.find((item) => item.id === ruleId)
    if (!rule) return
    recordHistory(`${rule.enabled ? '停用' : '启用'}${rule.name}规则`)
    rules = rules.map((item) => (item.id === ruleId ? { ...item, enabled: !item.enabled } : item))
    addActivity(
      `${rule.name}规则已${rule.enabled ? '停用' : '启用'}`,
      '命中清单已重新计算',
      rule.enabled ? 'warning' : 'success',
    )
  }

  function resetRules() {
    recordHistory('恢复默认规则优先级')
    rules = DEFAULT_RULES.map((rule) => ({ ...rule }))
    addActivity('规则已恢复默认顺序', '缺失 → 越界 → 跳题')
    notify('已恢复默认优先级', '规则命中清单已重新计算')
  }

  function handleBatch() {
    if (issues.length === 0) return
    recordHistory('批量修复低风险项')
    const result = applyBatch(snapshot(), issues)
    applySnapshot(result.snapshot)
    addActivity(
      `批量标准化 ${result.appliedCount} 个缺失值`,
      `${result.queued.length} 项进入人工确认队列`,
      result.queued.length > 0 ? 'warning' : 'success',
    )
    activeView = 'review'
    notify(
      '批量修复已生成',
      result.appliedCount > 0
        ? `已修复 ${result.appliedCount} 项低风险缺失，${result.queued.length} 项待逐项确认`
        : `${result.queued.length} 项已加入人工确认队列`,
      result.queued.length > 0 ? 'warning' : 'success',
    )
  }

  function handleIssueAction(action: IssueAction) {
    if (!decisionIssue) return
    const issue = decisionIssue
    recordHistory(action === 'keep' ? `保留 ${issue.respondentId} 原值` : `修复 ${issue.fieldLabel}`)
    applySnapshot(applyIssueAction(snapshot(), issue, action))
    decisionIssue = null
    addActivity(
      action === 'keep' ? '人工决定保留原值' : '人工确认修复',
      `${issue.fileName} · 第 ${issue.rowNumber} 行 · ${issue.fieldLabel}`,
      action === 'keep' ? 'warning' : 'success',
    )
    notify(
      action === 'keep' ? '已保留原值' : '修复已应用',
      '可随时使用顶部撤销回退',
      action === 'keep' ? 'warning' : 'success',
    )
  }

  function handlePendingAction(pending: PendingReview, action: IssueAction) {
    recordHistory(`确认 ${pending.issue.fieldLabel} 的修复`)
    applySnapshot(applyIssueAction(snapshot(), pending.issue, action))
    addActivity(
      action === 'keep' ? '冲突留档：保留原值' : '冲突已人工裁决',
      `${pending.issue.fileName} · 第 ${pending.issue.rowNumber} 行`,
      action === 'keep' ? 'warning' : 'success',
    )
    notify(action === 'keep' ? '已保留原值' : '修复已应用', '该审核项已移出队列，可通过撤销回退')
  }

  function skipPending(pending: PendingReview) {
    recordHistory('移出人工审核队列')
    applySnapshot(removePendingReview(snapshot(), pending.id))
    addActivity('审核项暂时移出队列', `${pending.issue.fileName} · ${pending.issue.fieldLabel}`, 'warning')
  }

  function exportResults() {
    const payload = {
      exportedAt: new Date().toISOString(),
      codebook: { id: codebook.id, version: codebook.version },
      rulePriority: rules.map((rule, index) => ({ priority: index + 1, ...rule })),
      datasets,
      decisions,
      pendingReviews: pendingReviews.map((item) => ({
        kind: item.kind,
        file: item.issue.fileName,
        row: item.issue.rowNumber,
        respondentId: item.issue.respondentId,
        field: item.issue.fieldLabel,
        value: item.issue.rawValue,
      })),
      openIssues: issues,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `field-qc-${new Date().toISOString().slice(0, 10)}.json`
    anchor.click()
    URL.revokeObjectURL(url)
    addActivity('导出质控结果', `${datasets.length} 份问卷 · ${issues.length} 个待处理命中`, 'success')
    notify('导出已开始', 'JSON 文件由浏览器本地生成')
  }

  onMount(() => {
    void loadSamples({ reset: true, record: false })
  })
</script>

<div class="app-shell">
  <Sidebar
    active={activeView}
    issueCount={issues.length}
    reviewCount={pendingReviews.length || conflictCount}
    onNavigate={(view) => (activeView = view)}
    onImport={() => (importOpen = true)}
  />

  <div class="workspace">
    <TopHeader
      active={activeView}
      undoCount={history.length}
      onUndo={undo}
      onImport={() => (importOpen = true)}
      onExport={exportResults}
    />

    <main class="workspace-main">
      {#if activeView === 'overview'}
        <OverviewView
          {datasets}
          {issues}
          {conflictCount}
          {ruleCounts}
          {units}
          {missingMarkers}
          {activity}
          {codebook}
          onOpenImport={() => (importOpen = true)}
          onOpenIssue={(issue) => (decisionIssue = issue)}
          onNavigate={(view) => (activeView = view)}
        />
      {:else if activeView === 'rules'}
        <RulesView
          {rules}
          {codebook}
          {ruleCounts}
          {units}
          {conflictCount}
          onMove={moveRule}
          onToggle={toggleRule}
          onReset={resetRules}
        />
      {:else}
        <ReviewView
          {issues}
          {pendingReviews}
          onBatch={handleBatch}
          onOpenIssue={(issue) => (decisionIssue = issue)}
          onPendingAction={handlePendingAction}
          onSkipPending={skipPending}
        />
      {/if}
    </main>
  </div>
</div>

{#if importOpen}
  <ImportModal
    codebookName={codebook.name}
    codebookVersion={codebook.version}
    onClose={() => (importOpen = false)}
    onFiles={(files) => void importFiles(files)}
    onLoadSamples={() => void loadSamples({ reset: true, record: datasets.length > 0 })}
  />
{/if}

{#if decisionIssue}
  <DecisionModal
    issue={decisionIssue}
    onClose={() => (decisionIssue = null)}
    onAction={handleIssueAction}
  />
{/if}

{#if booting}
  <div class="boot-screen" role="status" aria-live="polite">
    <div class="boot-logo">
      <svg viewBox="0 0 28 28" fill="none">
        <path d="M5 21.5 14 5l9 16.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M8.6 15h10.8M14 5v16.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" opacity=".6"/>
        <circle cx="14" cy="22" r="2.2" fill="currentColor"/>
      </svg>
    </div>
    <div class="boot-title">正在解析本地示例问卷</div>
    <div class="boot-sub">中文 · English · Français</div>
    <div class="boot-track"><span></span></div>
  </div>
{/if}

{#if toast}
  <div class:toast-warning={toast.tone === 'warning'} class="toast" role="status" aria-live="polite">
    <span class="toast-icon">
      {#if toast.tone === 'warning'}
        <CircleExclamationPoint size={17} strokeWidth={2} />
      {:else}
        <CircleCheck size={17} strokeWidth={2.1} />
      {/if}
    </span>
    <div>
      <strong>{toast.message}</strong>
      <p>{toast.detail}</p>
    </div>
  </div>
{/if}

<style>
  .boot-screen {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    color: #eef5ef;
    background:
      radial-gradient(circle at 50% 30%, rgba(75, 135, 103, 0.24), transparent 35%),
      #10291f;
  }

  .boot-logo {
    width: 50px;
    height: 50px;
    display: grid;
    place-items: center;
    border-radius: 14px;
    color: #d9efdc;
    background: linear-gradient(145deg, #2f765a, #194b38);
    border: 1px solid rgba(218, 242, 225, 0.18);
    box-shadow: 0 14px 35px rgba(0, 0, 0, 0.22);
  }

  .boot-logo svg {
    width: 30px;
    height: 30px;
  }

  .boot-title {
    margin-top: 17px;
    font-size: 13px;
    font-weight: 600;
  }

  .boot-sub {
    margin-top: 5px;
    color: rgba(225, 241, 230, 0.42);
    font-size: 9.5px;
    letter-spacing: 0.6px;
  }

  .boot-track {
    width: 150px;
    height: 2px;
    margin-top: 19px;
    border-radius: 99px;
    background: rgba(255, 255, 255, 0.1);
    overflow: hidden;
  }

  .boot-track span {
    display: block;
    width: 42%;
    height: 100%;
    border-radius: inherit;
    background: #8cc7a1;
    animation: loading 1.15s ease-in-out infinite;
  }

  .toast {
    position: fixed;
    right: 24px;
    bottom: 24px;
    z-index: 120;
    width: 340px;
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 13px 14px;
    border: 1px solid var(--brand-line);
    border-radius: 12px;
    background: #fff;
    box-shadow: 0 16px 45px rgba(16, 41, 31, 0.17);
    animation: toast-in 220ms ease both;
  }

  .toast.toast-warning {
    border-color: var(--amber-line);
  }

  .toast-icon {
    width: 29px;
    height: 29px;
    flex: 0 0 29px;
    display: grid;
    place-items: center;
    border-radius: 8px;
    color: var(--brand);
    background: var(--brand-soft);
  }

  .toast-warning .toast-icon {
    color: var(--amber);
    background: var(--amber-soft);
  }

  .toast strong {
    font-size: 11px;
  }

  .toast p {
    margin-top: 3px;
    color: var(--muted);
    font-size: 9.5px;
    line-height: 1.5;
  }

  @keyframes loading {
    0% { transform: translateX(-100%); }
    100% { transform: translateX(340%); }
  }

  @keyframes toast-in {
    from { opacity: 0; transform: translateY(8px); }
    to { opacity: 1; transform: translateY(0); }
  }
</style>
