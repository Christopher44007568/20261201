<script lang="ts">
  import {
    ArrowDown,
    ArrowUp,
    CircleExclamationPoint,
    GitCompareArrows,
    GripVertical,
    Languages,
    LockKeyhole,
    RotateCcw,
    ShieldAlert,
    SlidersHorizontal,
  } from '@lucide/svelte'
  import type { Codebook, RuleDefinition, RuleId, UnitInference } from '../types'

  let {
    rules,
    codebook,
    ruleCounts,
    units,
    conflictCount,
    onMove,
    onToggle,
    onReset,
  }: {
    rules: RuleDefinition[]
    codebook: Codebook
    ruleCounts: Record<RuleId, number>
    units: UnitInference[]
    conflictCount: number
    onMove: (from: number, to: number) => void
    onToggle: (ruleId: RuleId) => void
    onReset: () => void
  } = $props()

  const unitMap = $derived(new Map(units.map((unit) => [unit.fieldKey, unit])))

  function rangeLabel(min?: number, max?: number, unit?: string): string {
    if (min === undefined && max === undefined) return '不限制'
    return `${min ?? '−∞'} – ${max ?? '+∞'}${unit ? ` ${unit}` : ''}`
  }
</script>

<div class="page-head fade-in">
  <div>
    <div class="eyebrow"><SlidersHorizontal size={12} strokeWidth={2} /> RULE ORCHESTRATION</div>
    <h1 class="page-title">规则与代码本</h1>
    <p class="page-subtitle">调整规则优先级会影响建议动作与排序，但不会静默覆盖同格冲突。</p>
  </div>
  <button type="button" class="btn" onclick={onReset}>
    <RotateCcw size={14} strokeWidth={1.9} />
    恢复默认优先级
  </button>
</div>

<div class="policy-banner fade-in">
  <div class="policy-icon"><GitCompareArrows size={19} strokeWidth={1.8} /></div>
  <div class="policy-copy">
    <strong>冲突保护已开启</strong>
    <p>同一单元格命中“缺失”与“越界”时，无论优先级如何都进入人工裁决。当前有 {conflictCount} 个冲突单元格。</p>
  </div>
  <span class="pill pill-red"><ShieldAlert size={11} /> 高风险需逐项确认</span>
</div>

<div class="rules-grid fade-in">
  <section class="card priority-card">
    <div class="card-header">
      <div>
        <h2 class="card-title">规则优先级</h2>
        <p class="card-description">数字越小优先级越高。使用箭头调整执行与推荐顺序</p>
      </div>
      <span class="pill pill-neutral"><SlidersHorizontal size={10} /> {rules.filter((rule) => rule.enabled).length} 条启用</span>
    </div>
    <div class="rule-list">
      {#each rules as rule, index (rule.id)}
        <article class="rule-card" class:rule-disabled={!rule.enabled}>
          <div class="priority-rail">
            <GripVertical size={14} strokeWidth={1.7} class="grip" />
            <span class="priority-number">{index + 1}</span>
          </div>
          <div class="rule-main">
            <div class="rule-title-line">
              <span class="rule-title">{rule.name}</span>
              {#if rule.risk === 'high'}
                <span class="pill pill-amber">高风险</span>
              {:else}
                <span class="pill pill-green">低风险</span>
              {/if}
              <span class:pill-neutral={ruleCounts[rule.id] === 0} class="pill hit-pill">{ruleCounts[rule.id]} 次命中</span>
            </div>
            <p class="rule-desc">{rule.description}</p>
            <div class="rule-footer">
              <span class="rule-action">建议动作：{rule.actionLabel}</span>
              <span class="rule-key mono">{rule.id}</span>
            </div>
          </div>
          <div class="rule-controls">
            <button
              type="button"
              class="icon-btn"
              title="提高优先级"
              disabled={index === 0}
              onclick={() => onMove(index, index - 1)}
            >
              <ArrowUp size={14} />
            </button>
            <button
              type="button"
              class="icon-btn"
              title="降低优先级"
              disabled={index === rules.length - 1}
              onclick={() => onMove(index, index + 1)}
            >
              <ArrowDown size={14} />
            </button>
            <label class="switch" title={rule.enabled ? '停用规则' : '启用规则'}>
              <input
                type="checkbox"
                checked={rule.enabled}
                onchange={() => onToggle(rule.id)}
              />
              <span></span>
            </label>
          </div>
        </article>
      {/each}
    </div>
  </section>

  <aside class="rule-side">
    <section class="card unit-card">
      <div class="card-header">
        <div>
          <h2 class="card-title">单位推断</h2>
          <p class="card-description">代码本优先，命名模式与数值分布辅助</p>
        </div>
        <Languages size={16} strokeWidth={1.8} class="muted" />
      </div>
      <div class="unit-grid">
        {#each units.filter((unit) => unit.source === 'codebook').slice(0, 8) as unit}
          <div class="unit-item">
            <span class="unit-name">{unit.label}</span>
            <span class="unit-badge">{unit.unit}</span>
            <small>{Math.round(unit.confidence * 100)}%</small>
          </div>
        {/each}
      </div>
    </section>

    <section class="privacy-note">
      <LockKeyhole size={16} strokeWidth={1.8} />
      <div>
        <strong>规则只在本机运行</strong>
        <p>规则顺序、人工决定与撤销栈都保存在当前页面内存中，不调用远程服务。</p>
      </div>
    </section>
  </aside>
</div>

<section class="card codebook-card fade-in">
  <div class="card-header">
    <div>
      <div class="codebook-title-row">
        <h2 class="card-title">问卷代码本</h2>
        <span class="pill pill-blue">{codebook.version}</span>
      </div>
      <p class="card-description">{codebook.name} · 更新于 {codebook.updatedAt} · {codebook.fields.length} 个变量</p>
    </div>
    <span class="marker-summary">
      缺失标记：{codebook.missingMarkers.filter(Boolean).slice(0, 7).join(' · ')}
    </span>
  </div>
  <div class="table-wrap">
    <table class="data-table codebook-table">
      <thead>
        <tr>
          <th>变量 / Variable</th>
          <th>类型</th>
          <th>单位</th>
          <th>有效区间</th>
          <th>缺失标记</th>
          <th>异常跳题条件</th>
        </tr>
      </thead>
      <tbody>
        {#each codebook.fields as field}
          <tr>
            <td>
              <div class="field-name">{field.label}</div>
              <div class="field-alias mono">{field.key}</div>
            </td>
            <td><span class="type-badge">{field.type === 'number' ? '数值' : field.type === 'category' ? '分类' : '文本'}</span></td>
            <td class="mono">{unitMap.get(field.key)?.unit ?? '—'}</td>
            <td class="mono range-cell">{rangeLabel(field.min, field.max, field.unit)}</td>
            <td>
              {#if field.missingValues?.length}
                <span class="field-marker">{field.missingValues.join(' · ')}</span>
              {:else}
                <span class="muted">全局标记</span>
              {/if}
            </td>
            <td>
              {#if field.skipWhen}
                <span class="skip-rule"><CircleExclamationPoint size={11} /> {field.skipWhen.description}</span>
              {:else}
                <span class="muted">—</span>
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</section>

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

  .policy-banner {
    display: flex;
    align-items: center;
    gap: 13px;
    padding: 13px 17px;
    margin-bottom: 15px;
    border: 1px solid #edc6c1;
    border-radius: 13px;
    background: linear-gradient(90deg, #fff6f4, #fdfaf6);
  }

  .policy-icon {
    width: 35px;
    height: 35px;
    flex: 0 0 35px;
    display: grid;
    place-items: center;
    border-radius: 10px;
    color: var(--red);
    background: var(--red-soft);
  }

  .policy-copy {
    flex: 1;
  }

  .policy-copy strong {
    font-size: 11.5px;
  }

  .policy-copy p {
    margin-top: 2px;
    color: var(--muted);
    font-size: 10px;
    line-height: 1.5;
  }

  .rules-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.45fr) minmax(300px, 0.7fr);
    gap: 15px;
    align-items: start;
    margin-bottom: 15px;
  }

  .rule-list {
    border-top: 1px solid var(--line);
    padding: 7px 12px 13px;
  }

  .rule-card {
    display: flex;
    align-items: stretch;
    gap: 10px;
    padding: 13px 10px 13px 5px;
    border-bottom: 1px solid #edf0ea;
    transition: background 150ms ease, opacity 150ms ease;
  }

  .rule-card:last-child {
    border-bottom: 0;
  }

  .rule-card:hover {
    background: #fbfcfa;
  }

  .rule-disabled {
    opacity: 0.5;
  }

  .priority-rail {
    width: 44px;
    flex: 0 0 44px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 7px;
    padding-top: 2px;
    color: var(--muted-2);
    cursor: grab;
  }

  .priority-number {
    width: 24px;
    height: 24px;
    display: grid;
    place-items: center;
    border-radius: 7px;
    color: var(--brand);
    background: var(--brand-soft);
    font-size: 11px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .rule-main {
    flex: 1;
    min-width: 0;
  }

  .rule-title-line {
    display: flex;
    align-items: center;
    gap: 7px;
  }

  .rule-title {
    font-size: 13px;
    font-weight: 650;
  }

  .hit-pill {
    color: var(--amber);
    background: var(--amber-soft);
  }

  .rule-desc {
    margin-top: 5px;
    color: var(--muted);
    font-size: 10.5px;
    line-height: 1.55;
  }

  .rule-footer {
    margin-top: 8px;
    display: flex;
    align-items: center;
    gap: 9px;
    color: var(--muted-2);
    font-size: 9.5px;
  }

  .rule-action {
    color: var(--brand);
    font-weight: 550;
  }

  .rule-key {
    padding: 2px 5px;
    border-radius: 4px;
    background: var(--surface-strong);
    font-size: 8.5px;
  }

  .rule-controls {
    display: flex;
    align-items: center;
    gap: 1px;
  }

  .rule-controls .icon-btn {
    width: 28px;
    height: 28px;
  }

  .switch {
    position: relative;
    margin-left: 7px;
    width: 34px;
    height: 19px;
    cursor: pointer;
  }

  .switch input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .switch span {
    position: absolute;
    inset: 0;
    border-radius: 99px;
    background: #d6dcd5;
    transition: background 150ms ease;
  }

  .switch span::after {
    content: '';
    position: absolute;
    width: 15px;
    height: 15px;
    top: 2px;
    left: 2px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 2px rgba(22, 40, 29, 0.2);
    transition: transform 150ms ease;
  }

  .switch input:checked + span {
    background: var(--brand);
  }

  .switch input:checked + span::after {
    transform: translateX(15px);
  }

  .rule-side {
    display: flex;
    flex-direction: column;
    gap: 13px;
  }

  .unit-grid {
    border-top: 1px solid var(--line);
    padding: 7px 18px 14px;
  }

  .unit-item {
    display: grid;
    grid-template-columns: 1fr auto 34px;
    align-items: center;
    gap: 9px;
    padding: 8px 0;
    border-bottom: 1px solid #eff1ec;
    font-size: 10.5px;
  }

  .unit-item:last-child {
    border-bottom: 0;
  }

  .unit-name {
    color: var(--muted);
  }

  .unit-badge {
    min-width: 31px;
    padding: 3px 7px;
    border-radius: 5px;
    text-align: center;
    color: var(--brand);
    background: var(--brand-soft);
    font-size: 9.5px;
    font-weight: 650;
  }

  .unit-item small {
    color: var(--muted-2);
    font-size: 8.5px;
    text-align: right;
  }

  .privacy-note {
    display: flex;
    gap: 10px;
    padding: 16px;
    border: 1px solid var(--brand-line);
    border-radius: var(--radius);
    color: var(--brand-dark);
    background: var(--brand-soft);
  }

  .privacy-note :global(svg) {
    flex: 0 0 auto;
    margin-top: 1px;
  }

  .privacy-note strong {
    font-size: 10.5px;
  }

  .privacy-note p {
    margin-top: 3px;
    color: #567664;
    font-size: 9.5px;
    line-height: 1.5;
  }

  .codebook-card {
    overflow: hidden;
  }

  .codebook-title-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .marker-summary {
    max-width: 430px;
    color: var(--muted-2);
    font-size: 9.5px;
    line-height: 1.5;
    text-align: right;
  }

  .field-name {
    font-size: 11px;
    font-weight: 600;
  }

  .field-alias {
    margin-top: 3px;
    color: var(--muted-2);
    font-size: 8.5px;
  }

  .type-badge {
    display: inline-block;
    padding: 3px 7px;
    border-radius: 5px;
    color: var(--blue);
    background: var(--blue-soft);
    font-size: 9px;
    font-weight: 600;
  }

  .range-cell {
    color: var(--muted);
    font-size: 10px;
    white-space: nowrap;
  }

  .field-marker {
    color: var(--amber);
    font-size: 9.5px;
  }

  .skip-rule {
    display: inline-flex;
    align-items: flex-start;
    gap: 4px;
    max-width: 250px;
    color: var(--amber);
    font-size: 9.5px;
    line-height: 1.45;
  }

  .skip-rule :global(svg) {
    flex: 0 0 auto;
    margin-top: 1px;
  }
</style>
