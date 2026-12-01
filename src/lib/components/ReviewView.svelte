<script lang="ts">
  import {
    ArrowRight,
    Check,
    CircleCheck,
    ChevronRight,
    CircleExclamationPoint,
    ClipboardCheck,
    FileSpreadsheet,
    GitCompareArrows,
    ListFilter,
    Search,
    ShieldAlert,
    Sparkles,
    TriangleExclamationPoint,
    WandSparkles,
    X,
  } from '@lucide/svelte'
  import type { CellIssue, PendingReview, RuleId } from '../types'
  import type { IssueAction } from '../workbench'

  type ReviewFilter = 'all' | 'conflict' | 'high' | 'missing' | 'range' | 'skip'

  let {
    issues,
    pendingReviews,
    onBatch,
    onOpenIssue,
    onPendingAction,
    onSkipPending,
  }: {
    issues: CellIssue[]
    pendingReviews: PendingReview[]
    onBatch: () => void
    onOpenIssue: (issue: CellIssue) => void
    onPendingAction: (pending: PendingReview, action: IssueAction) => void
    onSkipPending: (pending: PendingReview) => void
  } = $props()

  let filter = $state<ReviewFilter>('all')
  let query = $state('')

  const conflictCount = $derived(issues.filter((issue) => issue.conflict).length)
  const highRiskCount = $derived(issues.filter((issue) => !issue.conflict && issue.risk === 'high').length)
  const autoFixable = $derived(issues.filter((issue) => !issue.conflict && issue.risk === 'low'))
  const conflictPending = $derived(pendingReviews.filter((item) => item.kind === 'conflict').length)
  const highPending = $derived(pendingReviews.filter((item) => item.kind === 'high-risk').length)

  const filteredIssues = $derived.by(() => {
    const search = query.trim().toLowerCase()
    return issues.filter((issue) => {
      const matchesFilter =
        filter === 'all' ||
        (filter === 'conflict' && issue.conflict) ||
        (filter === 'high' && issue.risk === 'high' && !issue.conflict) ||
        issue.hits.some((hit) => hit.ruleId === filter)
      if (!matchesFilter) return false
      if (!search) return true
      return `${issue.fileName} ${issue.respondentId} ${issue.village} ${issue.fieldLabel} ${issue.rawValue}`
        .toLowerCase()
        .includes(search)
    })
  })

  const filters: Array<{ id: ReviewFilter; label: string; count: number }> = $derived([
    { id: 'all', label: '全部', count: issues.length },
    { id: 'conflict', label: '规则冲突', count: conflictCount },
    { id: 'high', label: '高风险', count: highRiskCount },
    { id: 'missing', label: '缺失', count: issues.filter((issue) => issue.hits.some((hit) => hit.ruleId === 'missing')).length },
    { id: 'range', label: '越界', count: issues.filter((issue) => issue.hits.some((hit) => hit.ruleId === 'range')).length },
    { id: 'skip', label: '跳题', count: issues.filter((issue) => issue.hits.some((hit) => hit.ruleId === 'skip')).length },
  ])

  function ruleTone(ruleId: RuleId): string {
    if (ruleId === 'missing') return 'rule-missing'
    if (ruleId === 'range') return 'rule-range'
    return 'rule-skip'
  }

  function hitPreview(issue: CellIssue): string {
    return issue.hits.map((hit) => hit.ruleName).join(' + ')
  }
</script>

<div class="page-head fade-in">
  <div>
    <div class="eyebrow"><ClipboardCheck size={12} strokeWidth={2} /> HUMAN IN THE LOOP</div>
    <h1 class="page-title">修复审核</h1>
    <p class="page-subtitle">低风险缺失可批量标准化；越界、跳题与所有冲突必须逐项放行。</p>
  </div>
  <div class="head-actions">
    <span class="queue-summary"><strong>{pendingReviews.length}</strong> 项待人工确认</span>
    <button
      type="button"
      class="btn btn-primary"
      disabled={autoFixable.length === 0 && pendingReviews.length === issues.filter((issue) => issue.conflict || issue.risk === 'high').length}
      onclick={onBatch}
    >
      <WandSparkles size={15} strokeWidth={1.9} />
      批量修复低风险
      {#if autoFixable.length > 0}<span class="btn-count">{autoFixable.length}</span>{/if}
    </button>
  </div>
</div>

<style>
  .page-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    margin-bottom: 20px;
  }

  .page-head .eyebrow {
    margin-bottom: 10px;
  }

  .head-actions {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .queue-summary {
    color: var(--muted);
    font-size: 10.5px;
  }

  .queue-summary strong {
    color: var(--red);
    font-size: 13px;
  }

  .btn-count {
    display: grid;
    place-items: center;
    min-width: 18px;
    height: 18px;
    padding: 0 4px;
    border-radius: 99px;
    color: var(--brand);
    background: #fff;
    font-size: 9px;
  }

  .review-stats {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
    margin-bottom: 15px;
  }

  .review-stat {
    min-height: 61px;
    display: flex;
    align-items: center;
    gap: 11px;
    padding: 11px 15px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .rs-icon {
    width: 33px;
    height: 33px;
    flex: 0 0 33px;
    display: grid;
    place-items: center;
    border-radius: 9px;
  }

  .rs-red { color: var(--red); background: var(--red-soft); }
  .rs-amber { color: var(--amber); background: var(--amber-soft); }
  .rs-green { color: var(--brand); background: var(--brand-soft); }
  .rs-blue { color: var(--blue); background: var(--blue-soft); }

  .review-stat div {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .review-stat strong {
    font-size: 19px;
    line-height: 1;
    letter-spacing: -0.4px;
  }

  .review-stat span:not(.rs-icon) {
    color: var(--muted);
    font-size: 9.5px;
  }

  .review-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 365px;
    align-items: start;
    gap: 15px;
  }

  .issue-card {
    min-width: 0;
    overflow: hidden;
  }

  .issue-toolbar {
    min-height: 54px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 8px 14px 8px 17px;
  }

  .filter-tabs {
    display: flex;
    align-items: center;
    gap: 2px;
  }

  .filter-tabs button {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: 29px;
    padding: 0 9px;
    border: 0;
    border-radius: 7px;
    color: var(--muted);
    background: transparent;
    font-size: 10px;
    font-weight: 550;
    cursor: pointer;
    white-space: nowrap;
  }

  .filter-tabs button:hover {
    background: var(--surface-strong);
  }

  .filter-tabs button.active {
    color: var(--brand-dark);
    background: var(--brand-soft);
    font-weight: 650;
  }

  .filter-tabs button span {
    min-width: 16px;
    padding: 2px 4px;
    border-radius: 99px;
    color: inherit;
    background: rgba(0, 0, 0, 0.045);
    font-size: 8px;
    text-align: center;
  }

  .search-box {
    width: 195px;
    height: 30px;
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 0 9px;
    border: 1px solid var(--line);
    border-radius: 8px;
    color: var(--muted-2);
    background: #fafbf8;
  }

  .search-box:focus-within {
    border-color: var(--brand-line);
    box-shadow: 0 0 0 2px rgba(27, 107, 80, 0.08);
  }

  .search-box input {
    min-width: 0;
    flex: 1;
    border: 0;
    outline: 0;
    color: var(--ink);
    background: transparent;
    font-size: 9.5px;
  }

  .search-box input::placeholder {
    color: #a6aea7;
  }

  .search-clear {
    width: 18px;
    height: 18px;
    border: 0;
    border-radius: 50%;
    display: grid;
    place-items: center;
    color: var(--muted);
    background: var(--surface-strong);
    cursor: pointer;
  }

  .issue-table {
    table-layout: fixed;
  }

  .issue-table th:nth-child(1) { width: 18%; }
  .issue-table th:nth-child(2) { width: 10%; }
  .issue-table th:nth-child(3) { width: 20%; }
  .issue-table th:nth-child(4) { width: 200px; }
  .issue-table th:nth-child(5) { width: 72px; }
  .issue-table th:nth-child(6) { width: 110px; }

  .issue-table td {
    padding-top: 10px;
    padding-bottom: 10px;
  }

  .issue-table tr.conflict-row td {
    background: #fff9f7;
  }

  .issue-table tr.conflict-row:hover td {
    background: #fff5f1;
  }

  .file-cell {
    display: flex;
    align-items: center;
    gap: 5px;
    color: var(--ink);
    font-size: 9.5px;
    font-weight: 550;
  }

  .file-cell :global(svg) {
    flex: 0 0 auto;
    color: var(--brand);
  }

  .file-cell span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row-ref {
    margin-top: 3px;
    color: var(--muted-2);
    font-size: 8.5px;
  }

  .respondent {
    font-size: 10px;
    font-weight: 600;
  }

  .field-cell {
    font-size: 10.5px;
    font-weight: 600;
  }

  .raw-cell {
    margin-top: 3px;
    color: var(--red);
    font-size: 9px;
  }

  .rule-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .rule-tag {
    display: inline-flex;
    padding: 2px 5px;
    border-radius: 4px;
    font-size: 8.5px;
    font-weight: 600;
    white-space: nowrap;
  }

  .rule-missing { color: var(--amber); background: var(--amber-soft); }
  .rule-range { color: var(--red); background: var(--red-soft); }
  .rule-skip { color: var(--blue); background: var(--blue-soft); }

  .hit-preview {
    margin-top: 4px;
    color: var(--muted-2);
    font-size: 8.5px;
  }

  .row-action {
    min-height: 27px;
    padding: 0 7px;
    font-size: 9.5px;
  }

  .table-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 11px 16px;
    border-top: 1px solid var(--line);
    color: var(--muted-2);
    background: #fbfcfa;
    font-size: 8.5px;
  }

  .table-footer span {
    display: flex;
    align-items: center;
    gap: 5px;
  }

  .review-empty {
    padding: 58px 24px;
  }

  .empty-title {
    margin-bottom: 4px;
    color: var(--ink);
    font-size: 12px;
    font-weight: 600;
  }

  .review-queue {
    position: sticky;
    top: 78px;
    max-height: calc(100vh - 96px);
    display: flex;
    flex-direction: column;
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    background: #f7f9f5;
    overflow: hidden;
  }

  .queue-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    padding: 16px 17px 13px;
    border-bottom: 1px solid var(--line);
    background: #fff;
  }

  .queue-header h2 {
    font-size: 13.5px;
    font-weight: 650;
    letter-spacing: -0.1px;
  }

  .queue-header p {
    margin-top: 3px;
    color: var(--muted);
    font-size: 9px;
  }

  .queue-badges {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
  }

  .queue-empty {
    min-height: 230px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 28px;
    text-align: center;
  }

  .queue-check {
    width: 44px;
    height: 44px;
    margin-bottom: 12px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    color: #fff;
    background: linear-gradient(145deg, #4d9270, var(--brand));
    box-shadow: 0 5px 15px rgba(27, 107, 80, 0.18);
  }

  .queue-empty strong {
    font-size: 12px;
  }

  .queue-empty p {
    max-width: 235px;
    margin-top: 5px;
    color: var(--muted);
    font-size: 9.5px;
    line-height: 1.55;
  }

  .queue-list {
    overflow-y: auto;
    padding: 10px;
  }

  .pending-card {
    margin-bottom: 8px;
    border: 1px solid var(--line);
    border-radius: 11px;
    background: #fff;
    box-shadow: var(--shadow-sm);
    overflow: hidden;
  }

  .pending-card:last-child {
    margin-bottom: 0;
  }

  .pending-card.pending-conflict {
    border-color: var(--red-line);
    box-shadow: 0 4px 16px rgba(181, 62, 62, 0.07);
  }

  .pending-head {
    display: flex;
    align-items: flex-start;
    gap: 9px;
    padding: 11px 11px 8px;
  }

  .queue-index {
    width: 20px;
    height: 20px;
    flex: 0 0 20px;
    display: grid;
    place-items: center;
    border-radius: 6px;
    color: var(--amber);
    background: var(--amber-soft);
    font-size: 9px;
    font-weight: 700;
  }

  .queue-index.queue-index-conflict {
    color: var(--red);
    background: var(--red-soft);
  }

  .pending-title-wrap {
    flex: 1;
    min-width: 0;
  }

  .pending-kind {
    display: flex;
    align-items: center;
    gap: 4px;
    color: var(--red);
    font-size: 9px;
    font-weight: 700;
  }

  .pending-card:not(.pending-conflict) .pending-kind {
    color: var(--amber);
  }

  .pending-ref {
    margin-top: 3px;
    color: var(--muted-2);
    font-size: 8.5px;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .pending-close {
    width: 22px;
    height: 22px;
    margin-top: -2px;
  }

  .pending-body {
    padding: 2px 12px 10px 41px;
  }

  .pending-field {
    font-size: 10.5px;
    font-weight: 650;
  }

  .pending-change {
    margin-top: 6px;
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--muted-2);
    font-size: 9.5px;
  }

  .value-old {
    padding: 3px 6px;
    border-radius: 5px;
    color: var(--red);
    background: var(--red-soft);
    font-size: 9px;
  }

  .value-new {
    padding: 3px 6px;
    border-radius: 5px;
    color: var(--brand);
    background: var(--brand-soft);
    font-size: 9px;
  }

  .pending-choice {
    color: var(--red);
    font-weight: 600;
  }

  .risk-reason {
    display: flex;
    align-items: flex-start;
    gap: 5px;
    margin-top: 8px;
    padding: 7px 8px;
    border-radius: 6px;
    color: var(--amber);
    background: #fffaf4;
    font-size: 8.5px;
    line-height: 1.5;
  }

  .risk-reason :global(svg) {
    flex: 0 0 auto;
    margin-top: 1px;
  }

  .conflict-hits {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-top: 8px;
  }

  .hit-choice {
    min-height: 29px;
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 0 7px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: #fbfcfa;
    color: var(--muted);
    font-size: 8.5px;
    cursor: pointer;
  }

  .hit-choice:hover {
    border-color: var(--brand-line);
    background: var(--brand-soft);
  }

  .hit-choice-name {
    padding: 2px 4px;
    border-radius: 4px;
    font-weight: 650;
  }

  .hit-choice :global(svg) {
    margin-left: auto;
  }

  .pending-actions {
    display: flex;
    justify-content: flex-end;
    gap: 6px;
    padding: 8px 11px;
    border-top: 1px solid #eff1ec;
    background: #fbfcfa;
  }

  .pending-actions .btn {
    min-height: 27px;
    font-size: 9px;
  }
</style>

<section class="review-stats fade-in">
  <div class="review-stat">
    <span class="rs-icon rs-red"><GitCompareArrows size={16} strokeWidth={1.9} /></span>
    <div>
      <strong>{conflictCount}</strong>
      <span>规则冲突</span>
    </div>
  </div>
  <div class="review-stat">
    <span class="rs-icon rs-amber"><TriangleExclamationPoint size={16} strokeWidth={1.9} /></span>
    <div>
      <strong>{highRiskCount}</strong>
      <span>高风险待确认</span>
    </div>
  </div>
  <div class="review-stat">
    <span class="rs-icon rs-green"><Sparkles size={16} strokeWidth={1.9} /></span>
    <div>
      <strong>{autoFixable.length}</strong>
      <span>可批量标准化</span>
    </div>
  </div>
  <div class="review-stat">
    <span class="rs-icon rs-blue"><ClipboardCheck size={16} strokeWidth={1.9} /></span>
    <div>
      <strong>{pendingReviews.length}</strong>
      <span>审核队列</span>
    </div>
  </div>
</section>

<div class="review-layout fade-in">
  <section class="card issue-card">
    <div class="issue-toolbar">
      <div class="filter-tabs" role="tablist" aria-label="命中筛选">
        {#each filters as item}
          <button
            type="button"
            role="tab"
            aria-selected={filter === item.id}
            class:active={filter === item.id}
            onclick={() => (filter = item.id)}
          >
            {item.label}
            <span>{item.count}</span>
          </button>
        {/each}
      </div>
      <label class="search-box">
        <Search size={14} strokeWidth={1.9} />
        <input bind:value={query} placeholder="搜索文件、编号或字段" />
        {#if query}<button type="button" class="search-clear" onclick={() => (query = '')} aria-label="清除搜索"><X size={12} /></button>{/if}
      </label>
    </div>

    {#if filteredIssues.length > 0}
      <div class="table-wrap">
        <table class="data-table issue-table">
          <thead>
            <tr>
              <th>来源</th>
              <th>受访者</th>
              <th>字段 / 原值</th>
              <th>规则命中</th>
              <th>风险</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {#each filteredIssues as issue (issue.key)}
              <tr class:conflict-row={issue.conflict}>
                <td>
                  <div class="file-cell">
                    <FileSpreadsheet size={13} strokeWidth={1.8} />
                    <span>{issue.fileName}</span>
                  </div>
                  <div class="row-ref">第 {issue.rowNumber} 行 · {issue.village}</div>
                </td>
                <td>
                  <div class="respondent mono">{issue.respondentId}</div>
                </td>
                <td>
                  <div class="field-cell">{issue.fieldLabel}</div>
                  <div class="raw-cell mono">“{issue.rawValue || '空值'}”</div>
                </td>
                <td>
                  <div class="rule-tags">
                    {#each issue.hits as hit}
                      <span class="rule-tag {ruleTone(hit.ruleId)}">{hit.ruleName}</span>
                    {/each}
                  </div>
                  <div class="hit-preview">{hitPreview(issue)}</div>
                </td>
                <td>
                  {#if issue.conflict}
                    <span class="pill pill-red"><GitCompareArrows size={10} /> 冲突</span>
                  {:else if issue.risk === 'high'}
                    <span class="pill pill-amber"><ShieldAlert size={10} /> 高风险</span>
                  {:else}
                    <span class="pill pill-green"><Sparkles size={10} /> 可自动</span>
                  {/if}
                </td>
                <td>
                  <button
                    type="button"
                    class:btn-danger={issue.conflict}
                    class:btn-warning={!issue.conflict && issue.risk === 'high'}
                    class="btn btn-sm row-action"
                    onclick={() => onOpenIssue(issue)}
                  >
                    {issue.conflict ? '人工裁决' : issue.risk === 'high' ? '逐项确认' : '查看修复'}
                    <ChevronRight size={12} />
                  </button>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <div class="empty-state review-empty">
        <CircleCheck size={30} strokeWidth={1.5} />
        <div class="empty-title">没有匹配的待处理项</div>
        <div>调整筛选条件，或继续检查其他批次。</div>
      </div>
    {/if}
    <div class="table-footer">
      <span><ListFilter size={12} /> 显示 {filteredIssues.length} / {issues.length} 个命中单元格</span>
      <span>所有改动均进入可撤销历史</span>
    </div>
  </section>

  <aside class="review-queue">
    <div class="queue-header">
      <div>
        <h2>人工确认队列</h2>
        <p>批量修复后按项放行，不做“全部同意”</p>
      </div>
      <div class="queue-badges">
        {#if conflictPending > 0}<span class="pill pill-red">{conflictPending} 冲突</span>{/if}
        {#if highPending > 0}<span class="pill pill-amber">{highPending} 高风险</span>{/if}
      </div>
    </div>

    {#if pendingReviews.length === 0}
      <div class="queue-empty">
        <span class="queue-check"><Check size={18} strokeWidth={2.2} /></span>
        <strong>审核队列为空</strong>
        <p>点击“批量修复低风险”生成待确认项，或从左侧逐项处理。</p>
      </div>
    {:else}
      <div class="queue-list">
        {#each pendingReviews as pending, index (pending.id)}
          <article class:pending-conflict={pending.kind === 'conflict'} class="pending-card">
            <div class="pending-head">
              <span class:queue-index-conflict={pending.kind === 'conflict'} class="queue-index">{index + 1}</span>
              <div class="pending-title-wrap">
                <div class="pending-kind">
                  {#if pending.kind === 'conflict'}
                    <GitCompareArrows size={11} /> 规则冲突 · 人工裁决
                  {:else}
                    <ShieldAlert size={11} /> 高风险 · 逐项确认
                  {/if}
                </div>
                <div class="pending-ref">{pending.issue.fileName} · 第 {pending.issue.rowNumber} 行</div>
              </div>
              <button type="button" class="icon-btn pending-close" title="移出队列" onclick={() => onSkipPending(pending)}>
                <X size={13} />
              </button>
            </div>
            <div class="pending-body">
              <div class="pending-field">{pending.issue.fieldLabel}</div>
              <div class="pending-change">
                <span class="value-old mono">“{pending.issue.rawValue}”</span>
                <ArrowRight size={12} />
                {#if pending.kind === 'conflict'}
                  <span class="pending-choice">请选择</span>
                {:else}
                  <span class="value-new mono">“{pending.issue.suggestedValue || '空值'}”</span>
                {/if}
              </div>
              {#if pending.kind === 'conflict'}
                <div class="conflict-hits">
                  {#each pending.issue.hits as hit}
                    <button type="button" class="hit-choice" onclick={() => onPendingAction(pending, hit.ruleId)}>
                      <span class="hit-choice-name {ruleTone(hit.ruleId)}">{hit.ruleName}</span>
                      <span>{hit.actionLabel}</span>
                      <ChevronRight size={11} />
                    </button>
                  {/each}
                </div>
              {:else}
                <div class="risk-reason">
                  <CircleExclamationPoint size={12} />
                  {pending.issue.hits[0]?.message}
                </div>
              {/if}
            </div>
            <div class="pending-actions">
              {#if pending.kind === 'conflict'}
                <button type="button" class="btn btn-sm" onclick={() => onPendingAction(pending, 'keep')}>
                  保留原值
                </button>
              {:else}
                <button type="button" class="btn btn-sm" onclick={() => onSkipPending(pending)}>跳过</button>
                <button type="button" class="btn btn-sm btn-primary" onclick={() => onPendingAction(pending, pending.issue.recommendedRuleId)}>
                  <Check size={12} strokeWidth={2.2} />
                  确认应用
                </button>
              {/if}
            </div>
          </article>
        {/each}
      </div>
    {/if}
  </aside>
</div>
