<script lang="ts">
  import { compareInterval } from '../lib/core/selectors';
  import { timelineStore } from '../lib/stores/timelineStore.svelte';

  const interval = $derived(
    timelineStore.comparing && timelineStore.compareA && timelineStore.compareB
      ? compareInterval(timelineStore.doc.events, timelineStore.compareA, timelineStore.compareB)
      : null
  );

  const eventTitle = (id: string | null) =>
    id ? timelineStore.doc.events[id]?.title ?? '未知事件' : '';
</script>

{#if interval}
  <div class="compare-banner">
    <div class="endpoints">
      <span class="ep ep-a">A：{eventTitle(timelineStore.compareA)}</span>
      <span class="muted">⇄</span>
      <span class="ep ep-b">B：{eventTitle(timelineStore.compareB)}</span>
    </div>
    <div class="legend">
      <span><i class="swatch common"></i>共同 {interval.common.size}</span>
      <span><i class="swatch only-a"></i>仅 A {interval.onlyA.size}</span>
      <span><i class="swatch only-b"></i>仅 B {interval.onlyB.size}</span>
      <span class="muted">区间仅显示双向可达事件（{interval.events.length} 个）</span>
    </div>
    <button class="ghost" onclick={() => timelineStore.cancelCompare()}>取消比较</button>
  </div>
{:else if timelineStore.compareA}
  <div class="compare-banner picking">
    <span>已选择端点 A：<strong>{eventTitle(timelineStore.compareA)}</strong>，请再点击一个事件作为端点 B</span>
    <button class="ghost" onclick={() => timelineStore.resetCompareSelection()}>清除选择</button>
  </div>
{/if}

<style>
  .compare-banner {
    display: flex;
    align-items: center;
    gap: 18px;
    padding: 10px 22px;
    background: linear-gradient(90deg, rgba(56, 189, 248, 0.12), rgba(244, 114, 182, 0.12));
    border-bottom: 1px solid var(--border);
    flex-wrap: wrap;
  }

  .compare-banner.picking {
    background: rgba(245, 158, 11, 0.12);
  }

  .endpoints {
    display: flex;
    gap: 10px;
    align-items: center;
    font-size: 13px;
  }

  .ep {
    padding: 3px 10px;
    border-radius: 999px;
    border: 1px solid var(--border);
  }

  .ep-a {
    color: var(--only-a);
  }

  .ep-b {
    color: var(--only-b);
  }

  .legend {
    display: flex;
    gap: 14px;
    align-items: center;
    font-size: 12px;
    flex: 1;
    flex-wrap: wrap;
  }

  .swatch {
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 3px;
    margin-right: 4px;
  }

  .swatch.common {
    background: var(--common);
  }

  .swatch.only-a {
    background: var(--only-a);
  }

  .swatch.only-b {
    background: var(--only-b);
  }
</style>
