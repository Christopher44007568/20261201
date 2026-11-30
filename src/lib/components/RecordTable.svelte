<script lang="ts">
  import type { Candidate, DataRecord, RecordAssessment } from '../engine/types';
  import { actionLabel } from '../engine/adoptions';
  import EvidencePanel from './EvidencePanel.svelte';

  export let records: DataRecord[];
  export let assessments: Record<string, RecordAssessment>;
  export let adoptedIds: string[];
  export let affectedIds: string[];
  export let selections: Map<string, Candidate>;

  import { createEventDispatcher } from 'svelte';

  const dispatch = createEventDispatcher<{
    select: { recordId: string; candidate: Candidate };
  }>();

  let expandedIds = new Set<string>();

  function toggle(recordId: string) {
    if (expandedIds.has(recordId)) expandedIds.delete(recordId);
    else expandedIds.add(recordId);
    expandedIds = new Set(expandedIds);
  }

  const statusLabel: Record<DataRecord['status'], string> = {
    active: '活动',
    draft: '草稿',
    archived: '归档',
    excluded: '排除'
  };

  function displayValue(value: number | null): string {
    return value === null ? '空（null）' : String(value);
  }
</script>

<div class="table-scroll">
  <table>
    <thead>
      <tr>
        <th>ID</th>
        <th>分组</th>
        <th>序号</th>
        <th>当前值</th>
        <th>状态</th>
        <th>证据与候选</th>
        <th>采纳情况</th>
      </tr>
    </thead>
    <tbody>
      {#each records as record (record.id)}
        {@const assessment = assessments[record.id]}
        {@const adopted = adoptedIds.includes(record.id)}
        {@const affected = affectedIds.includes(record.id)}
        <tr class:affected>
          <td class="mono">{record.id}</td>
          <td>{record.group}</td>
          <td>{record.seq}</td>
          <td>
            <span class:zero={record.value === 0} class:empty={record.value === null}>
              {displayValue(record.value)}
            </span>
          </td>
          <td><span class="tag info">{statusLabel[record.status]}</span></td>
          <td>
            {#if assessment}
              <EvidencePanel
                assessment={assessment}
                selected={selections.get(record.id) ?? null}
                expanded={expandedIds.has(record.id)}
                on:select={(event) =>
                  dispatch('select', { recordId: record.id, candidate: event.detail })}
                on:toggle={() => toggle(record.id)}
              />
            {/if}
          </td>
          <td>
            {#if adopted}
              <span class="tag ok">已采纳</span>
            {:else if selections.get(record.id)}
              <span class="tag warning">
                待采纳：{actionLabel(selections.get(record.id)?.action ?? 'keep')}
              </span>
            {:else}
              <span class="muted">未选择</span>
            {/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .table-scroll {
    overflow-x: auto;
  }

  .zero {
    color: var(--ok);
    font-weight: 600;
  }

  .empty {
    color: var(--warning);
    font-style: italic;
  }
</style>
