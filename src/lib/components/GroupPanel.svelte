<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import type { GroupRule, GroupStats, RuleId } from '../engine/types';

  export let group: string;
  export let rule: GroupRule;
  export let stats: GroupStats;

  const dispatch = createEventDispatcher<{ change: { group: string; rule: GroupRule } }>();

  const ruleOptions: { id: RuleId; label: string }[] = [
    { id: 'limit', label: '上下限' },
    { id: 'quantile', label: '分位数' },
    { id: 'neighbor', label: '相邻序列' },
    { id: 'group', label: '分组上下文' },
    { id: 'status', label: '记录状态' },
    { id: 'missing', label: '空值' },
    { id: 'zerocolumn', label: '整列为零' }
  ];

  let dirty = false;
  let draft: GroupRule = structuredClone(rule);

  $: if (!dirty && JSON.stringify(rule) !== JSON.stringify(draft)) {
    draft = structuredClone(rule);
  }

  function markDirty() {
    dirty = true;
  }

  function commit() {
    draft = {
      ...draft,
      lowerQuantile: clamp(draft.lowerQuantile),
      upperQuantile: clamp(draft.upperQuantile)
    };
    dispatch('change', { group, rule: structuredClone(draft) });
    dirty = false;
  }

  function clamp(value: number) {
    return Math.min(1, Math.max(0, value));
  }

  function toggleRule(id: RuleId) {
    markDirty();
    if (draft.enabledRules.includes(id)) {
      draft.enabledRules = draft.enabledRules.filter((ruleId) => ruleId !== id);
    } else {
      draft.enabledRules = [...draft.enabledRules, id];
    }
  }

  function formatNumber(value: number | null): string {
    return value === null ? '—' : value.toFixed(3);
  }
</script>

<div class="panel">
  <div class="panel-title">
    分组阈值配置 · {group}
    {#if stats.allZero}
      <span class="tag warning">整列为零</span>
    {/if}
  </div>

  <div class="stat-grid">
    <div class="stat-box">
      <div class="num">{stats.count}</div>
      <div class="label">参与统计记录</div>
    </div>
    <div class="stat-box">
      <div class="num">{formatNumber(stats.mean)}</div>
      <div class="label">组均值</div>
    </div>
    <div class="stat-box">
      <div class="num">{formatNumber(stats.std)}</div>
      <div class="label">标准差</div>
    </div>
    <div class="stat-box">
      <div class="num">{formatNumber(stats.median)}</div>
      <div class="label">中位数</div>
    </div>
    <div class="stat-box">
      <div class="num">{formatNumber(stats.lowerQuantileValue)}</div>
      <div class="label">下分位值</div>
    </div>
    <div class="stat-box">
      <div class="num">{formatNumber(stats.upperQuantileValue)}</div>
      <div class="label">上分位值</div>
    </div>
  </div>

  <div class="form-grid">
    <label>
      硬下限
      <input
        type="number"
        bind:value={draft.lowerLimit}
        on:change={() => {
          markDirty();
          commit();
        }}
      />
    </label>
    <label>
      硬上限
      <input
        type="number"
        bind:value={draft.upperLimit}
        on:change={() => {
          markDirty();
          commit();
        }}
      />
    </label>
    <label>
      下分位数
      <input
        type="number"
        step="0.01"
        min="0"
        max="1"
        bind:value={draft.lowerQuantile}
        on:change={commit}
      />
    </label>
    <label>
      上分位数
      <input
        type="number"
        step="0.01"
        min="0"
        max="1"
        bind:value={draft.upperQuantile}
        on:change={commit}
      />
    </label>
    <label>
      z 分数阈值
      <input
        type="number"
        step="0.1"
        bind:value={draft.zScoreThreshold}
        on:change={commit}
      />
    </label>
    <label>
      相邻序列 σ 倍数
      <input
        type="number"
        step="0.1"
        bind:value={draft.neighborSigma}
        on:change={commit}
      />
    </label>
  </div>

  <div class="rule-toggles">
    <span class="muted">启用证据源：</span>
    {#each ruleOptions as option (option.id)}
      <button
        class="ghost toggle"
        class:on={draft.enabledRules.includes(option.id)}
        on:click={() => {
          toggleRule(option.id);
          commit();
        }}
      >
        {draft.enabledRules.includes(option.id) ? '✓' : '○'} {option.label}
      </button>
    {/each}
  </div>
</div>

<style>
  .form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 10px;
    margin: 14px 0;
  }

  label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    color: var(--muted);
    font-size: 12px;
  }

  .rule-toggles {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  .toggle.on {
    border-color: var(--primary);
    color: var(--primary);
    background: var(--primary-soft);
  }
</style>
