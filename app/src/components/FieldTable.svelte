<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import type { FieldKey, FieldRow } from '../lib/types';
  import { FIELD_DEFS, FIELD_LABEL } from '../lib/fields';

  export let rows: FieldRow[];

  const dispatch = createEventDispatcher<{ clear: FieldKey }>();

  const statusText = {
    pending: '待复核',
    confirmed: '已确认',
    false_positive: '误判'
  } as const;
</script>

<div class="panel">
  <h3>字段表（应用结果）</h3>
  <table>
    <thead>
      <tr>
        <th>字段</th>
        <th>当前值</th>
        <th>来源</th>
        <th>状态</th>
        <th></th>
      </tr>
    </thead>
    <tbody>
      {#each rows as row (row.fieldKey)}
        <tr>
          <td><strong>{FIELD_LABEL[row.fieldKey]}</strong>
            <div class="muted small">{FIELD_DEFS.find((d) => d.key === row.fieldKey)?.unit}</div>
          </td>
          <td>
            {#if row.value}{row.value}{:else}<span class="muted">尚无命中</span>{/if}
            {#if row.manuallySet}<span class="badge confirmed">人工</span>{/if}
          </td>
          <td class="small">
            {#if row.manuallySet}<span class="badge pending">手动应用</span>{:else if row.sourceRuleId}<code>{row.sourceRuleId}</code>{:else}<span class="muted">—</span>{/if}
            {#if row.sectionIndex !== null}<div class="muted">章节 {row.sectionIndex}</div>{/if}
          </td>
          <td>
            {#if row.value}<span class="badge {row.status}">{statusText[row.status]}</span>{:else}<span class="muted">—</span>{/if}
          </td>
          <td>
            {#if row.manuallySet}
              <button on:click={() => dispatch('clear', row.fieldKey)}>恢复自动</button>
            {/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  h3 {
    margin: 0 0 12px;
  }
  .small {
    font-size: 12px;
  }
</style>
