<script lang="ts">
  import {
    ArrowRight,
    Check,
    ClipboardCheck,
    Clock3,
    FileSpreadsheet,
    Files,
    GitCompareArrows,
    Languages,
    ShieldCheck,
    Sparkles,
    TriangleExclamationPoint,
    Upload,
  } from '@lucide/svelte'
  import { LOCALE_LABELS } from '../codebook'
  import type {
    ActivityEntry,
    CellIssue,
    Codebook,
    Dataset,
    MissingInference,
    RuleId,
    UnitInference,
    ViewName,
  } from '../types'

  let {
    datasets,
    issues,
    conflictCount,
    ruleCounts,
    units,
    missingMarkers,
    activity,
    codebook,
    onOpenImport,
    onOpenIssue,
    onNavigate,
  }: {
    datasets: Dataset[]
    issues: CellIssue[]
    conflictCount: number
    ruleCounts: Record<RuleId, number>
    units: UnitInference[]
    missingMarkers: MissingInference[]
    activity: ActivityEntry[]
    codebook: Codebook
    onOpenImport: () => void
    onOpenIssue: (issue: CellIssue) => void
    onNavigate: (view: ViewName) => void
  } = $props()

  const localeOrder = ['zh', 'en', 'fr'] as const
  const totalRows = $derived(datasets.reduce((sum, dataset) => sum + dataset.rows.length, 0))
  const mappedColumns = $derived(
    datasets.reduce((sum, dataset) => sum + Object.keys(dataset.columnMap).length, 0),
  )
  const conflictIssues = $derived(issues.filter((issue) => issue.conflict).slice(0, 3))
  const displayUnits = $derived(units.filter((unit) => unit.source === 'codebook').slice(0, 5))
  const inferredMissing = $derived(missingMarkers.slice(0, 5))

  function statusFor(dataset: Dataset): string {
    return dataset.unknownHeaders.length === 0 ? '字段完整映射' : `${dataset.unknownHeaders.length} 个待映射`
  }
</script>

<div class="page-head fade-in">
  <div>
    <div class="eyebrow"><span class="live-dot"></span> SURVEY QUALITY CONTROL</div>
    <h1 class="page-title">质控工作台</h1>
    <p class="page-subtitle">多语问卷已归一到同一代码本。先处理冲突，再放行高风险修复。</p>
  </div>
  <button type="button" class="btn" onclick={onOpenImport}>
    <Upload size={15} strokeWidth={2} />
    添加问卷 CSV
  </button>
</div>

<section class="stat-grid stats fade-in" aria-label="质控概览">
  <article class="stat-card">
    <div class="stat-label"><Files size={14} strokeWidth={1.9} /> 已导入问卷</div>
    <div class="stat-value">{datasets.length}<span> 份</span></div>
    <div class="stat-meta">{totalRows} 条记录 · {mappedColumns} 个已映射列</div>
    <div class="stat-icon"><FileSpreadsheet size={16} strokeWidth={1.9} /></div>
  </article>
  <article class="stat-card">
    <div class="stat-label"><TriangleExclamationPoint size={14} strokeWidth={1.9} /> 规则命中</div>
    <div class="stat-value">{issues.length}<span> 项</span></div>
    <div class="stat-meta">缺失 {ruleCounts.missing} · 越界 {ruleCounts.range} · 跳题 {ruleCounts.skip}</div>
    <div class="stat-icon icon-amber"><GitCompareArrows size={16} strokeWidth={1.9} /></div>
  </article>
  <article class="stat-card">
    <div class="stat-label"><GitCompareArrows size={14} strokeWidth={1.9} /> 规则冲突</div>
    <div class="stat-value text-red">{conflictCount}<span> 个单元格</span></div>
    <div class="stat-meta">须人工选择采用哪一条规则</div>
    <div class="stat-icon icon-red"><ClipboardCheck size={16} strokeWidth={1.9} /></div>
  </article>
  <article class="stat-card">
    <div class="stat-label"><ShieldCheck size={14} strokeWidth={1.9} /> 本地保护</div>
    <div class="stat-value text-green">100<span>%</span></div>
    <div class="stat-meta">解析、规则与导出均在浏览器完成</div>
    <div class="stat-icon"><ShieldCheck size={16} strokeWidth={1.9} /></div>
  </article>
</section>

<div class="overview-grid fade-in">
  <div class="overview-main">
    <section class="card source-card">
      <div class="card-header">
        <div>
          <h2 class="card-title">数据源</h2>
          <p class="card-description">中文、English、Français 表头按代码本别名自动归一</p>
        </div>
        <div class="legend">
          <span><i class="legend-dot green"></i>已映射</span>
          <span><i class="legend-dot amber"></i>待核对</span>
        </div>
      </div>
      <div class="source-list">
        {#each datasets as dataset, index}
          <div class="source-row">
            <div class="file-icon"><FileSpreadsheet size={18} strokeWidth={1.7} /></div>
            <div class="source-main">
              <div class="source-name-line">
                <span class="source-name">{dataset.name}</span>
                <span class="pill pill-neutral">{LOCALE_LABELS[dataset.locale]}</span>
                {#if index === 0}<span class="pill pill-green"><Check size={10} strokeWidth={2.4} /> 已校验</span>{/if}
              </div>
              <div class="source-meta">
                <span>{dataset.rows.length} 条记录</span>
                <span class="meta-sep"></span>
                <span>{Object.keys(dataset.columnMap).length} / {codebook.fields.length} 字段</span>
                <span class="meta-sep"></span>
                <span>分隔符 {dataset.delimiter === '\t' ? 'TAB' : `“${dataset.delimiter}”`}</span>
              </div>
              <div class="mapping-track">
                <span style={`width: ${Math.min(100, Object.keys(dataset.columnMap).length / codebook.fields.length * 100)}%`}></span>
              </div>
            </div>
            <div class="source-status" class:status-warn={dataset.unknownHeaders.length > 0}>
              {statusFor(dataset)}
            </div>
          </div>
        {/each}
        {#if datasets.length === 0}
          <div class="empty-state">
            <FileSpreadsheet size={26} strokeWidth={1.5} />
            <div>还没有问卷数据，导入 CSV 开始检查。</div>
          </div>
        {/if}
      </div>
      <button type="button" class="import-strip" onclick={onOpenImport}>
        <span class="import-plus">+</span>
        <span>拖入更多 CSV，或点击选择文件</span>
        <span class="import-langs"><Languages size={13} /> 自动识别表头语言</span>
      </button>
    </section>

    <section class="card conflict-card">
      <div class="card-header">
        <div>
          <h2 class="card-title">优先裁决 <span class="title-count">{conflictCount}</span></h2>
          <p class="card-description">同一单元格命中多条规则，系统不会自动替你取舍</p>
        </div>
        <button type="button" class="btn btn-sm" onclick={() => onNavigate('review')}>
          查看全部 <ArrowRight size={13} strokeWidth={2} />
        </button>
      </div>
      {#if conflictIssues.length > 0}
        <div class="conflict-list">
          {#each conflictIssues as issue}
            <button type="button" class="conflict-row" onclick={() => onOpenIssue(issue)}>
              <div class="conflict-mark"><GitCompareArrows size={17} strokeWidth={1.8} /></div>
              <div class="conflict-body">
                <div class="conflict-title">
                  <span>{issue.fileName}</span>
                  <span class="cell-ref">第 {issue.rowNumber} 行 · {issue.fieldLabel}</span>
                </div>
                <div class="conflict-value">
                  原始值 <strong class="mono">“{issue.rawValue}”</strong>
                  <span class="rule-path">
                    {issue.hits.map((hit) => hit.ruleName).join(' + ')}
                  </span>
                </div>
              </div>
              <span class="conflict-action">人工裁决 <ArrowRight size={13} /></span>
            </button>
          {/each}
        </div>
      {:else}
        <div class="all-clear">
          <span class="clear-icon"><Check size={16} strokeWidth={2.4} /></span>
          <div>
            <strong>当前没有规则冲突</strong>
            <p>继续处理高风险修复项即可完成本轮质控。</p>
          </div>
        </div>
      {/if}
    </section>
  </div>

  <aside class="overview-side">
    <section class="card inference-card">
      <div class="inference-head">
        <div class="spark-icon"><Sparkles size={17} strokeWidth={1.8} /></div>
        <div>
          <div class="inference-title">代码本推断</div>
          <div class="inference-sub">{codebook.name} · {codebook.version}</div>
        </div>
      </div>
      <div class="inference-section">
        <div class="section-label">数值单位</div>
        <div class="unit-list">
          {#each displayUnits as unit}
            <div class="unit-row">
              <span>{unit.label}</span>
              <span class="unit-value">{unit.unit}</span>
              <span class="confidence" title="由字段名称、代码本与数值分布推断">{Math.round(unit.confidence * 100)}%</span>
            </div>
          {/each}
        </div>
      </div>
      <div class="divider"></div>
      <div class="inference-section">
        <div class="section-label">缺失标记</div>
        <div class="marker-list">
          {#each inferredMissing as marker}
            <span class="marker">{marker.marker}<small>×{marker.count}</small></span>
          {:else}
            <span class="muted marker-empty">当前数据未发现缺失标记</span>
          {/each}
        </div>
      </div>
      <button type="button" class="inference-link" onclick={() => onNavigate('rules')}>
        查看代码本与规则优先级 <ArrowRight size={13} strokeWidth={2} />
      </button>
    </section>

    <section class="card activity-card">
      <div class="card-header compact">
        <div>
          <h2 class="card-title">操作记录</h2>
          <p class="card-description">撤销会连同命中清单一起回退</p>
        </div>
        <Clock3 size={15} strokeWidth={1.8} class="muted" />
      </div>
      <div class="activity-list">
        {#each activity.slice(0, 5) as entry}
          <div class="activity-row">
            <span class="activity-dot" class:dot-warn={entry.tone === 'warning'} class:dot-success={entry.tone === 'success'}></span>
            <div>
              <div class="activity-message">{entry.message}</div>
              <div class="activity-detail">{entry.detail}</div>
            </div>
            <time>{new Date(entry.at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</time>
          </div>
        {/each}
      </div>
    </section>
  </aside>
</div>

<style>
  .page-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    margin-bottom: 22px;
  }

  .live-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #4d9d72;
    box-shadow: 0 0 0 4px rgba(77, 157, 114, 0.1);
  }

  .page-head .eyebrow {
    margin-bottom: 10px;
  }

  .stats {
    margin-bottom: 15px;
  }

  .stat-value span {
    font-size: 12px;
    font-weight: 500;
    letter-spacing: 0;
    color: var(--muted);
  }

  .stat-icon.icon-amber {
    color: var(--amber);
    background: var(--amber-soft);
  }

  .stat-icon.icon-red {
    color: var(--red);
    background: var(--red-soft);
  }

  .overview-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.55fr) minmax(320px, 0.72fr);
    gap: 15px;
    align-items: start;
  }

  .overview-main,
  .overview-side {
    display: flex;
    flex-direction: column;
    gap: 15px;
  }

  .legend {
    display: flex;
    align-items: center;
    gap: 13px;
    padding-top: 3px;
    color: var(--muted-2);
    font-size: 9.5px;
  }

  .legend span {
    display: flex;
    align-items: center;
    gap: 5px;
  }

  .legend-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
  }

  .legend-dot.green { background: #64a27e; }
  .legend-dot.amber { background: #d49b63; }

  .source-list {
    border-top: 1px solid var(--line);
  }

  .source-row {
    display: flex;
    align-items: center;
    gap: 13px;
    padding: 13px 20px;
    border-bottom: 1px solid #edf0ea;
  }

  .file-icon {
    width: 38px;
    height: 38px;
    flex: 0 0 38px;
    border-radius: 10px;
    display: grid;
    place-items: center;
    color: var(--brand);
    background: var(--brand-soft);
  }

  .source-main {
    flex: 1;
    min-width: 0;
  }

  .source-name-line {
    display: flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
  }

  .source-name {
    max-width: 260px;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 12.5px;
    font-weight: 600;
    white-space: nowrap;
  }

  .source-meta {
    display: flex;
    align-items: center;
    gap: 7px;
    margin-top: 5px;
    color: var(--muted-2);
    font-size: 9.5px;
  }

  .meta-sep {
    width: 2px;
    height: 2px;
    border-radius: 50%;
    background: #b5beb6;
  }

  .mapping-track {
    width: 100%;
    max-width: 255px;
    height: 3px;
    margin-top: 8px;
    border-radius: 99px;
    background: #edf0ea;
    overflow: hidden;
  }

  .mapping-track span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: #68a17f;
  }

  .source-status {
    font-size: 10px;
    font-weight: 550;
    color: var(--brand);
    white-space: nowrap;
  }

  .source-status.status-warn {
    color: var(--amber);
  }

  .import-strip {
    width: calc(100% - 34px);
    margin: 14px 17px 17px;
    min-height: 42px;
    padding: 0 14px;
    display: flex;
    align-items: center;
    gap: 10px;
    border: 1px dashed var(--line-strong);
    border-radius: 9px;
    color: var(--muted);
    background: #fbfcfa;
    cursor: pointer;
    font-size: 11px;
  }

  .import-strip:hover {
    border-color: var(--brand-line);
    color: var(--brand);
    background: #f7fbf8;
  }

  .import-plus {
    width: 19px;
    height: 19px;
    display: grid;
    place-items: center;
    border-radius: 6px;
    color: var(--brand);
    background: var(--brand-soft);
    font-size: 14px;
  }

  .import-langs {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 9.5px;
    color: var(--muted-2);
  }

  .title-count {
    display: inline-grid;
    place-items: center;
    min-width: 19px;
    height: 19px;
    margin-left: 4px;
    border-radius: 99px;
    color: var(--red);
    background: var(--red-soft);
    font-size: 10px;
  }

  .conflict-list {
    border-top: 1px solid var(--line);
  }

  .conflict-row {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 13px 20px;
    border: 0;
    border-bottom: 1px solid #edf0ea;
    background: transparent;
    text-align: left;
    cursor: pointer;
  }

  .conflict-row:hover {
    background: #fdf9f7;
  }

  .conflict-row:last-child {
    border-bottom: 0;
  }

  .conflict-mark {
    width: 34px;
    height: 34px;
    flex: 0 0 34px;
    border-radius: 9px;
    display: grid;
    place-items: center;
    color: var(--red);
    background: var(--red-soft);
  }

  .conflict-body {
    flex: 1;
    min-width: 0;
  }

  .conflict-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 11px;
    font-weight: 600;
  }

  .cell-ref {
    color: var(--muted-2);
    font-size: 9.5px;
    font-weight: 500;
  }

  .conflict-value {
    margin-top: 5px;
    color: var(--muted);
    font-size: 10.5px;
    display: flex;
    gap: 5px;
    align-items: center;
  }

  .conflict-value strong {
    color: var(--red);
    font-weight: 600;
  }

  .rule-path {
    margin-left: 5px;
    color: var(--amber);
  }

  .conflict-action {
    display: flex;
    align-items: center;
    gap: 4px;
    color: var(--red);
    font-size: 10px;
    font-weight: 650;
    white-space: nowrap;
  }

  .all-clear {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 0 20px 20px;
    padding: 16px;
    border-radius: 10px;
    background: var(--brand-soft);
  }

  .clear-icon {
    width: 32px;
    height: 32px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    color: #fff;
    background: var(--brand);
  }

  .all-clear strong { font-size: 11.5px; }
  .all-clear p { margin-top: 3px; font-size: 10px; color: var(--muted); }

  .inference-head {
    padding: 18px 19px 15px;
    display: flex;
    align-items: center;
    gap: 11px;
    background: linear-gradient(140deg, #f0f7f2, #fbfcfa);
    border-radius: var(--radius-lg) var(--radius-lg) 0 0;
    border-bottom: 1px solid var(--line);
  }

  .spark-icon {
    width: 34px;
    height: 34px;
    display: grid;
    place-items: center;
    border-radius: 10px;
    color: var(--brand);
    background: #fff;
    border: 1px solid var(--brand-line);
  }

  .inference-title {
    font-size: 12.5px;
    font-weight: 650;
  }

  .inference-sub {
    margin-top: 3px;
    font-size: 9.5px;
    color: var(--muted);
  }

  .inference-section {
    padding: 15px 19px;
  }

  .section-label {
    margin-bottom: 10px;
    font-size: 9.5px;
    font-weight: 650;
    letter-spacing: 0.7px;
    text-transform: uppercase;
    color: var(--muted-2);
  }

  .unit-row {
    display: grid;
    grid-template-columns: 1fr auto 42px;
    align-items: center;
    gap: 8px;
    padding: 5px 0;
    font-size: 10.5px;
    color: var(--muted);
  }

  .unit-value {
    min-width: 31px;
    padding: 2px 7px;
    border-radius: 5px;
    text-align: center;
    color: var(--brand);
    background: var(--brand-soft);
    font-size: 9.5px;
    font-weight: 650;
  }

  .confidence {
    text-align: right;
    color: var(--muted-2);
    font-size: 9px;
    font-variant-numeric: tabular-nums;
  }

  .marker-list {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
  }

  .marker {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 7px;
    border-radius: 6px;
    color: var(--amber);
    background: var(--amber-soft);
    font-family: 'SFMono-Regular', Consolas, monospace;
    font-size: 9.5px;
  }

  .marker small {
    color: #c89a6d;
    font-size: 8px;
  }

  .marker-empty {
    font-size: 10px;
  }

  .inference-link {
    width: 100%;
    min-height: 39px;
    padding: 0 19px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border: 0;
    border-top: 1px solid var(--line);
    color: var(--brand);
    background: #fbfcfa;
    font-size: 10.5px;
    font-weight: 600;
    cursor: pointer;
    border-radius: 0 0 var(--radius-lg) var(--radius-lg);
  }

  .inference-link:hover {
    background: var(--brand-soft);
  }

  .card-header.compact {
    padding-bottom: 11px;
  }

  .activity-list {
    padding: 0 18px 13px;
  }

  .activity-row {
    display: grid;
    grid-template-columns: 7px minmax(0, 1fr) auto;
    gap: 8px;
    padding: 9px 0;
    border-bottom: 1px solid #eff1ec;
  }

  .activity-row:last-child { border-bottom: 0; }

  .activity-dot {
    width: 6px;
    height: 6px;
    margin-top: 5px;
    border-radius: 50%;
    background: #72a88a;
  }

  .activity-dot.dot-warn { background: #d08d51; }
  .activity-dot.dot-success { background: #3e8b63; }

  .activity-message {
    font-size: 10.5px;
    line-height: 1.4;
    font-weight: 550;
  }

  .activity-detail {
    margin-top: 2px;
    font-size: 9px;
    line-height: 1.45;
    color: var(--muted-2);
  }

  .activity-row time {
    color: var(--muted-2);
    font-size: 8.5px;
    font-variant-numeric: tabular-nums;
  }
</style>
