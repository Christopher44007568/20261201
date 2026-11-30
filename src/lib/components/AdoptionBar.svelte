<script lang="ts">
  import type { Adoption, AuditReport } from '../engine/types';
  import { createEventDispatcher } from 'svelte';

  export let pendingCount: number;
  export let adoptions: Adoption[];
  export let auditReport: AuditReport | null;

  const dispatch = createEventDispatcher<{
    adopt: void;
    rollback: string;
    audit: void;
    import: File;
    reset: void;
  }>();

  let fileInput: HTMLInputElement | undefined;

  $: batches = (() => {
    const map = new Map<string, { batchId: string; adoptedAt: number; count: number }>();
    for (const adoption of adoptions) {
      const current = map.get(adoption.batchId);
      if (current) current.count += 1;
      else map.set(adoption.batchId, {
        batchId: adoption.batchId,
        adoptedAt: adoption.adoptedAt,
        count: 1
      });
    }
    return [...map.values()].sort((a, b) => b.adoptedAt - a.adoptedAt);
  })();

  function onFileChange(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) dispatch('import', file);
    input.value = '';
  }

  function formatTime(timestamp: number): string {
    return new Date(timestamp).toLocaleTimeString('zh-CN');
  }
</script>

<div class="panel">
  <div class="panel-title">采纳与回滚</div>
  <div class="bar">
    <button disabled={pendingCount === 0} on:click={() => dispatch('adopt')}>
      批量采纳（{pendingCount} 条待处理）
    </button>
    <button class="secondary" on:click={() => dispatch('audit')}>审计核验</button>
    <button class="ghost" on:click={() => fileInput?.click()}>导入本地 CSV</button>
    <button class="ghost" on:click={() => dispatch('reset')}>重置示例数据</button>
    <input
      bind:this={fileInput}
      type="file"
      accept=".csv,text/csv"
      hidden
      on:change={onFileChange}
    />
  </div>

  {#if auditReport}
    <div class={`audit ${auditReport.ok ? 'ok' : 'bad'}`}>
      <strong>
        审计结果：{auditReport.ok ? '通过' : '存在不一致'} ·
        采纳数量 {auditReport.adoptedCount}
      </strong>
      {#each auditReport.entries.filter((entry) => !entry.ok) as entry (entry.adoptionId)}
        <div class="audit-problem">
          <span class="mono">{entry.recordId}</span>：{entry.problems.join('；')}
        </div>
      {/each}
    </div>
  {/if}

  {#if batches.length > 0}
    <div class="batches">
      <span class="muted">采纳批次（可整批一次回滚）：</span>
      {#each batches as batch (batch.batchId)}
        <span class="batch-chip">
          {batch.batchId} · {formatTime(batch.adoptedAt)} · {batch.count} 条
          <button class="danger small" on:click={() => dispatch('rollback', batch.batchId)}>
            回滚
          </button>
        </span>
      {/each}
    </div>
  {/if}
</div>

<style>
  .bar {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }

  .audit {
    margin-top: 12px;
    border-radius: 8px;
    padding: 10px 12px;
    font-size: 13px;
  }

  .audit.ok {
    background: var(--ok-soft);
    color: var(--ok);
  }

  .audit.bad {
    background: var(--critical-soft);
    color: var(--critical);
  }

  .audit-problem {
    margin-top: 4px;
    font-size: 12px;
  }

  .batches {
    margin-top: 12px;
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
  }

  .batch-chip {
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 4px 10px;
    font-size: 12px;
    background: #fafbfe;
  }

  .small {
    padding: 2px 8px;
    font-size: 11px;
    margin-left: 6px;
  }
</style>
