<script lang="ts">
  import type { Candidate, RecordAssessment } from '../engine/types';
  import { actionLabel } from '../engine/adoptions';

  export let assessment: RecordAssessment;
  export let selected: Candidate | null;
  export let expanded: boolean;

  import { createEventDispatcher } from 'svelte';

  const dispatch = createEventDispatcher<{
    select: Candidate;
    toggle: void;
  }>();

  function formatValue(value: number | null): string {
    if (value === null) return '空值';
    return Number.isInteger(value) ? String(value) : value.toFixed(3);
  }

  const severityLabel = {
    info: '信息',
    warning: '警告',
    critical: '严重'
  } as const;
</script>

<div class="evidence-wrap">
  <button class="ghost expand-btn" on:click={() => dispatch('toggle')}>
    {expanded ? '收起证据链' : `展开证据链（${assessment.evidences.length} 条）`}
  </button>

  {#if assessment.hasConflict}
    <div class="conflict-banner">
      规则冲突：{assessment.candidates
        .filter((candidate) => candidate.action !== 'keep')
        .map((candidate) => actionLabel(candidate.action))
        .join(' / ')}
      候选互斥，已并列展示，请人工裁决
    </div>
  {/if}

  {#if expanded}
    {#each assessment.evidences as evidence (evidence.rule)}
      <div class={`evidence-card ${evidence.severity}`}>
        <div class="evidence-head">
          <span class={`tag ${evidence.severity}`}>{severityLabel[evidence.severity]}</span>
          <strong>{evidence.message}</strong>
        </div>
        <div class="facts mono muted">
          {JSON.stringify(evidence.facts)}
        </div>
        {#if evidence.candidates.length > 0}
          <div class="candidate-line">
            {#each evidence.candidates as candidate (candidate.action + String(candidate.suggestedValue))}
              <button
                class="action-chip"
                class:selected={
                  selected !== null &&
                  selected.action === candidate.action &&
                  selected.suggestedValue === candidate.suggestedValue
                }
                on:click={() => dispatch('select', candidate)}
                title={candidate.reason}
              >
                {actionLabel(candidate.action)}
                {#if candidate.action !== 'exclude' && candidate.action !== 'keep'}
                  → {formatValue(candidate.suggestedValue)}
                {/if}
              </button>
            {/each}
          </div>
          <div class="muted reason">{evidence.candidates[0].reason}</div>
        {/if}
      </div>
    {/each}
  {/if}
</div>

<style>
  .evidence-wrap {
    min-width: 260px;
  }

  .expand-btn {
    padding: 3px 10px;
    font-size: 12px;
  }

  .evidence-head {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-bottom: 4px;
  }

  .facts {
    font-size: 11px;
    word-break: break-all;
    margin-bottom: 6px;
  }

  .candidate-line {
    display: flex;
    flex-wrap: wrap;
  }

  .reason {
    font-size: 11px;
    margin-top: 2px;
  }
</style>
