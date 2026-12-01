<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import type { Hit, ReviewStatus, Rule } from '../lib/types';
  import { FIELD_LABEL } from '../lib/fields';

  export let hits: Hit[];
  export let rules: Rule[];
  export let sectionHeadings: string[];

  const dispatch = createEventDispatcher<{
    status: { id: string; status: ReviewStatus };
    edit: { id: string; value: string };
    note: { id: string; note: string };
    apply: string;
  }>();

  const ruleName = (id: string) => rules.find((rule) => rule.id === id)?.name ?? id;
  const statusLabel: Record<ReviewStatus, string> = {
    pending: '待复核',
    confirmed: '已确认',
    false_positive: '误判'
  };

  function emitEdit(id: string, event: Event): void {
    dispatch('edit', { id, value: (event.target as HTMLInputElement).value });
  }

  function emitNote(id: string, event: Event): void {
    dispatch('note', { id, note: (event.target as HTMLInputElement).value });
  }
</script>

<div class="panel">
  <h3>命中复核（{hits.length}）</h3>
  <p class="muted hint">同一位置被多条规则命中时，按优先级合并为一条，来源中 #1 为生效规则。</p>
  <table>
    <thead>
      <tr>
        <th>字段 / 章节</th>
        <th>命中原文与提取值</th>
        <th>命中来源（优先顺序）</th>
        <th>复核</th>
      </tr>
    </thead>
    <tbody>
      {#each hits as hit (hit.id)}
        <tr class:fp={hit.status === 'false_positive'}>
          <td>
            <strong>{FIELD_LABEL[hit.fieldKey]}</strong>
            <div class="muted small">{sectionHeadings[hit.sectionIndex] ?? `章节 ${hit.sectionIndex}`}</div>
          </td>
          <td class="value-cell">
            <div class="snippet">“{hit.snippet}”</div>
            <label class="edit-label">提取值
              <input
                value={hit.editedValue ?? hit.value}
                on:change={(event) => emitEdit(hit.id, event)}
              />
            </label>
            <input
              class="note"
              placeholder="复核备注"
              value={hit.note}
              on:change={(event) => emitNote(hit.id, event)}
            />
          </td>
          <td>
            <ol class="sources">
              {#each hit.sources as source (source.ruleId)}
                <li class:winner={source.ruleId === hit.winnerRuleId}>
                  <span class="rank">#{source.rank}</span>
                  {ruleName(source.ruleId)}
                  <span class="muted">（优先级 {source.priority}）</span>
                  {#if source.ruleId === hit.winnerRuleId}<span class="badge confirmed">生效</span>{/if}
                </li>
              {/each}
            </ol>
          </td>
          <td class="review-cell">
            <span class="badge {hit.status}">{statusLabel[hit.status]}</span>
            <div class="btn-group">
              <button class:primary={hit.status === 'confirmed'}
                on:click={() => dispatch('status', { id: hit.id, status: 'confirmed' })}>确认</button>
              <button class:danger={hit.status === 'false_positive'}
                on:click={() => dispatch('status', { id: hit.id, status: 'false_positive' })}>误判</button>
              <button on:click={() => dispatch('status', { id: hit.id, status: 'pending' })}>重置</button>
            </div>
            <button class="apply" on:click={() => dispatch('apply', hit.id)}>应用到字段表</button>
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  h3 {
    margin: 0 0 6px;
  }
  .hint {
    margin: 0 0 12px;
    font-size: 12px;
  }
  .fp {
    opacity: 0.55;
  }
  .small {
    font-size: 12px;
  }
  .snippet {
    background: #f1f3f5;
    border-radius: 6px;
    padding: 4px 8px;
    margin-bottom: 6px;
    max-width: 320px;
    word-break: break-all;
  }
  .edit-label,
  .note {
    display: block;
    color: var(--muted);
    font-size: 12px;
    margin-bottom: 6px;
    max-width: 320px;
  }
  .sources {
    margin: 0;
    padding-left: 18px;
    font-size: 12px;
  }
  .sources li {
    margin-bottom: 4px;
  }
  .sources .winner {
    font-weight: 700;
  }
  .rank {
    color: var(--primary);
    font-weight: 700;
  }
  .review-cell {
    min-width: 130px;
  }
  .btn-group {
    display: flex;
    gap: 4px;
    margin: 8px 0;
    flex-wrap: wrap;
  }
  .apply {
    width: 100%;
  }
</style>
