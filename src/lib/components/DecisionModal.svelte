<script lang="ts">
  import {
    ArrowRight,
    Check,
    FileSpreadsheet,
    GitCompareArrows,
    ShieldAlert,
    Sparkles,
    X,
  } from '@lucide/svelte'
  import type { CellIssue } from '../types'
  import type { IssueAction } from '../workbench'

  let {
    issue,
    onClose,
    onAction,
  }: {
    issue: CellIssue
    onClose: () => void
    onAction: (action: IssueAction) => void
  } = $props()

  const isConflict = $derived(issue.conflict)
  const isHighRisk = $derived(issue.risk === 'high')
</script>

<svelte:window onkeydown={(event) => event.key === 'Escape' && onClose()} />

<div
  class="modal-backdrop"
  role="presentation"
  onclick={(event) => event.currentTarget === event.target && onClose()}
>
  <!-- svelte-ignore a11y_no_noninteractive_element_to_interactive_role -->
  <section
    class="decision-modal"
    role="dialog"
    aria-modal="true"
    aria-labelledby="decision-title"
    tabindex="-1"
  >
    <div class:conflict-head={isConflict} class="decision-head">
      <div class="decision-head-icon">
        {#if isConflict}
          <GitCompareArrows size={20} strokeWidth={1.9} />
        {:else if isHighRisk}
          <ShieldAlert size={20} strokeWidth={1.9} />
        {:else}
          <Sparkles size={20} strokeWidth={1.9} />
        {/if}
      </div>
      <div class="decision-heading">
        <div class:conflict-eyebrow={isConflict} class="decision-eyebrow">
          {#if isConflict}
            RULE CONFLICT · 需要人工裁决
          {:else if isHighRisk}
            HIGH RISK · 逐项确认
          {:else}
            LOW RISK · 缺失标准化
          {/if}
        </div>
        <h2 id="decision-title">
          {isConflict ? '同一单元格命中多条规则' : issue.fieldLabel}
        </h2>
        <p>
          {#if isConflict}
            系统不会按优先级自动取舍。请选择采用的规则，或保留原始值。
          {:else}
            请核对修改内容。所有操作都会记录，并可通过顶部“撤销”回退。
          {/if}
        </p>
      </div>
      <button type="button" class="icon-btn" onclick={onClose} aria-label="关闭">
        <X size={17} />
      </button>
    </div>

    <div class="decision-body">
      <div class="cell-context">
        <div class="context-item">
          <span>来源文件</span>
          <strong><FileSpreadsheet size={12} /> {issue.fileName}</strong>
        </div>
        <div class="context-item">
          <span>记录</span>
          <strong>第 {issue.rowNumber} 行 · {issue.village}</strong>
        </div>
        <div class="context-item">
          <span>受访者</span>
          <strong class="mono">{issue.respondentId}</strong>
        </div>
        <div class="context-item">
          <span>字段</span>
          <strong>{issue.fieldLabel}</strong>
        </div>
      </div>

      <div class="value-compare">
        <div class="value-block">
          <span>当前原值</span>
          <strong class="mono old-value">“{issue.rawValue || '空值'}”</strong>
          {#if issue.unit}<small>单位：{issue.unit}</small>{/if}
        </div>
        <span class="compare-arrow"><ArrowRight size={18} strokeWidth={1.7} /></span>
        <div class="value-block suggested">
          <span>{isConflict ? '系统建议（按优先级）' : '拟修复为'}</span>
          <strong class="mono new-value">
            {#if isConflict}
              {issue.hits[0]?.ruleName}
            {:else}
              “{issue.suggestedValue || '空值'}”
            {/if}
          </strong>
          {#if isConflict}<small>仍需你手动选择</small>{/if}
        </div>
      </div>

      {#if isConflict}
        <div class="decision-prompt">
          <GitCompareArrows size={14} />
          <span>{issue.hits.length} 条规则同时命中，请选择一种处理方式</span>
        </div>
      {/if}

      <div class="hit-list">
        {#each issue.hits as hit}
          <article class="hit-card">
            <span class="hit-priority">{hit.priority}</span>
            <div class="hit-copy">
              <div class="hit-title-line">
                <strong>{hit.ruleName}</strong>
                {#if hit.risk === 'high'}
                  <span class="pill pill-amber">高风险</span>
                {:else}
                  <span class="pill pill-green">低风险</span>
                {/if}
              </div>
              <p>{hit.message}</p>
              <div class="hit-suggestion">
                建议：<span class="mono">“{hit.suggestedValue || '空值'}”</span>
                <span>· {hit.actionLabel}</span>
              </div>
            </div>
            {#if isConflict}
              <button type="button" class="btn btn-sm apply-rule" onclick={() => onAction(hit.ruleId)}>
                采用此规则
                <Check size={12} strokeWidth={2.2} />
              </button>
            {/if}
          </article>
        {/each}
      </div>

      <div class="decision-warning">
        <ShieldAlert size={14} />
        <span>
          {isHighRisk
            ? '该修改会改变问卷答案。请确认内容与田野记录一致；应用后仍可在顶部撤销。'
            : '缺失标记会被标准化为空值，此操作进入撤销历史。'}
        </span>
      </div>
    </div>

    <div class="decision-foot">
      <button type="button" class="btn" onclick={() => onAction('keep')}>
        保留原值
      </button>
      <div class="foot-spacer"></div>
      <button type="button" class="btn btn-ghost" onclick={onClose}>稍后处理</button>
      {#if !isConflict}
        <button type="button" class="btn btn-primary" onclick={() => onAction(issue.recommendedRuleId)}>
          <Check size={14} strokeWidth={2.2} />
          {isHighRisk ? '确认应用' : '应用修复'}
        </button>
      {/if}
    </div>
  </section>
</div>

<style>
  .modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: 70;
    display: grid;
    place-items: center;
    padding: 30px;
    background: rgba(13, 29, 21, 0.48);
    backdrop-filter: blur(6px);
    animation: backdrop-in 160ms ease both;
  }

  .decision-modal {
    width: 650px;
    max-width: 100%;
    max-height: calc(100vh - 60px);
    border-radius: 18px;
    background: var(--surface);
    box-shadow: var(--shadow-lg);
    overflow: hidden auto;
    animation: modal-in 190ms ease both;
  }

  .decision-head {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 20px 22px 17px;
    background: linear-gradient(135deg, #f5faf6, #fbfcfa);
    border-bottom: 1px solid var(--line);
  }

  .decision-head.conflict-head {
    background: linear-gradient(135deg, #fff4f1, #fdfaf7);
  }

  .decision-head-icon {
    width: 39px;
    height: 39px;
    flex: 0 0 39px;
    display: grid;
    place-items: center;
    border-radius: 11px;
    color: var(--brand);
    background: var(--brand-soft);
    border: 1px solid var(--brand-line);
  }

  .conflict-head .decision-head-icon {
    color: var(--red);
    background: var(--red-soft);
    border-color: var(--red-line);
  }

  .decision-heading {
    flex: 1;
  }

  .decision-eyebrow {
    color: var(--brand);
    font-size: 8.5px;
    font-weight: 700;
    letter-spacing: 1px;
  }

  .decision-eyebrow.conflict-eyebrow {
    color: var(--red);
  }

  .decision-heading h2 {
    margin-top: 6px;
    font-size: 17px;
    font-weight: 650;
    letter-spacing: -0.3px;
  }

  .decision-heading p {
    margin-top: 4px;
    color: var(--muted);
    font-size: 10px;
    line-height: 1.5;
  }

  .decision-body {
    padding: 18px 22px 20px;
  }

  .cell-context {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
  }

  .context-item {
    min-width: 0;
    padding: 9px 10px;
    border-radius: 8px;
    background: var(--surface-subtle);
    border: 1px solid #eef1ec;
  }

  .context-item > span {
    display: block;
    color: var(--muted-2);
    font-size: 8px;
    margin-bottom: 4px;
  }

  .context-item strong {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
    color: var(--ink);
    font-size: 9.5px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .value-compare {
    display: grid;
    grid-template-columns: 1fr 32px 1fr;
    align-items: stretch;
    gap: 8px;
    margin-top: 13px;
  }

  .value-block {
    padding: 12px 13px;
    border: 1px solid var(--line);
    border-radius: 10px;
  }

  .value-block > span {
    display: block;
    color: var(--muted-2);
    font-size: 8.5px;
  }

  .value-block strong {
    display: block;
    margin-top: 6px;
    font-size: 17px;
    font-weight: 650;
  }

  .old-value { color: var(--red); }
  .new-value { color: var(--brand); }

  .value-block small {
    display: block;
    margin-top: 4px;
    color: var(--muted-2);
    font-size: 8px;
  }

  .value-block.suggested {
    background: #f7fbf8;
    border-color: var(--brand-line);
  }

  .compare-arrow {
    display: grid;
    place-items: center;
    color: var(--muted-2);
  }

  .decision-prompt {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 13px;
    color: var(--red);
    font-size: 10px;
    font-weight: 600;
  }

  .hit-list {
    display: flex;
    flex-direction: column;
    gap: 7px;
    margin-top: 10px;
  }

  .hit-card {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 11px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: #fff;
  }

  .hit-priority {
    width: 23px;
    height: 23px;
    flex: 0 0 23px;
    display: grid;
    place-items: center;
    border-radius: 7px;
    color: var(--brand);
    background: var(--brand-soft);
    font-size: 10px;
    font-weight: 700;
  }

  .hit-copy {
    flex: 1;
    min-width: 0;
  }

  .hit-title-line {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .hit-title-line strong {
    font-size: 10.5px;
  }

  .hit-copy p {
    margin-top: 3px;
    color: var(--muted);
    font-size: 9px;
    line-height: 1.45;
  }

  .hit-suggestion {
    margin-top: 4px;
    color: var(--muted-2);
    font-size: 8.5px;
  }

  .hit-suggestion span:first-of-type {
    color: var(--brand);
  }

  .apply-rule {
    min-height: 28px;
    font-size: 9px;
  }

  .decision-warning {
    display: flex;
    align-items: flex-start;
    gap: 7px;
    margin-top: 14px;
    padding: 9px 10px;
    border-radius: 8px;
    color: var(--amber);
    background: var(--amber-soft);
    font-size: 8.5px;
    line-height: 1.55;
  }

  .decision-warning :global(svg) {
    flex: 0 0 auto;
    margin-top: 1px;
  }

  .decision-foot {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 13px 22px;
    border-top: 1px solid var(--line);
    background: #fbfcfa;
  }

  .foot-spacer {
    flex: 1;
  }

  @keyframes backdrop-in {
    from { opacity: 0; }
    to { opacity: 1; }
  }

  @keyframes modal-in {
    from { opacity: 0; transform: translateY(8px) scale(0.985); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
</style>
