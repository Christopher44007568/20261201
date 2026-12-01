<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import type { Rule } from '../lib/types';
  import { FIELD_LABEL } from '../lib/fields';

  export let rules: Rule[];
  export let affectedSections: number[] | null;

  const dispatch = createEventDispatcher<{
    edit: Rule;
    delete: string;
    toggle: string;
  }>();

  const rangeText = (rule: Rule) =>
    rule.sectionRange
      ? `第 ${rule.sectionRange.start}–${rule.sectionRange.end} 章`
      : '全文';
</script>

<div class="panel">
  <h3>规则列表（{rules.length}）</h3>
  {#if affectedSections}
    <div class="affected-tip">上次章节范围调整仅重算了章节：{affectedSections.join('、')}，其它记录复核状态原样保留。</div>
  {/if}
  <table>
    <thead>
      <tr>
        <th>优先级</th>
        <th>规则 / 字段</th>
        <th>匹配</th>
        <th>章节范围</th>
        <th>前后文</th>
        <th>状态</th>
        <th></th>
      </tr>
    </thead>
    <tbody>
      {#each [...rules].sort((a, b) => a.priority - b.priority) as rule (rule.id)}
        <tr class:disabled={!rule.enabled}>
          <td><strong>{rule.priority}</strong></td>
          <td>
            <div>{rule.name}</div>
            <div class="muted">{FIELD_LABEL[rule.fieldKey]}</div>
          </td>
          <td>
            <code>{rule.matchMode === 'keyword' ? '关键词' : '正则'}</code>
            <div class="muted small">{rule.patterns[0]?.slice(0, 28) ?? '—'}{rule.patterns.length > 1 ? ' …' : ''}</div>
          </td>
          <td>{rangeText(rule)}</td>
          <td>
            {#if rule.context}
              <span class="badge pending">{rule.context.position === 'before' ? '前文' : '后文'} · {rule.context.windowChars}字</span>
            {:else}
              <span class="muted">无</span>
            {/if}
          </td>
          <td>
            <button on:click={() => dispatch('toggle', rule.id)}>
              {rule.enabled ? '启用中' : '已停用'}
            </button>
          </td>
          <td class="row-actions">
            <button on:click={() => dispatch('edit', rule)}>编辑</button>
            <button class="danger" on:click={() => dispatch('delete', rule.id)}>删除</button>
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
  .disabled {
    opacity: 0.55;
  }
  .small {
    font-size: 12px;
    margin-top: 2px;
    max-width: 220px;
    word-break: break-all;
  }
  .row-actions {
    white-space: nowrap;
  }
  .affected-tip {
    background: var(--primary-soft);
    color: var(--primary);
    border-radius: 6px;
    padding: 8px 10px;
    margin-bottom: 10px;
    font-size: 12px;
  }
</style>
