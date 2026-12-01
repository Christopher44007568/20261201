<script lang="ts">
  import { computeLayout, NODE_HEIGHT, NODE_WIDTH } from '../lib/core/layout';
  import { applyFilter, compareInterval, sideOf } from '../lib/core/selectors';
  import { timelineStore } from '../lib/stores/timelineStore.svelte';
  import EventNode from './EventNode.svelte';

  const layout = $derived(
    computeLayout(timelineStore.doc.events, timelineStore.doc.branches)
  );

  const filteredEvents = $derived(
    applyFilter(timelineStore.doc.events, timelineStore.filter)
  );
  const filteredIds = $derived(new Set(filteredEvents.map((event) => event.id)));

  const interval = $derived(
    timelineStore.comparing && timelineStore.compareA && timelineStore.compareB
      ? compareInterval(
          timelineStore.doc.events,
          timelineStore.compareA,
          timelineStore.compareB
        )
      : null
  );

  function isDimmed(eventId: string): boolean {
    if (!filteredIds.has(eventId)) return true;
    if (interval && !interval.reachableIds.has(eventId)) return true;
    return false;
  }

  function edgeClass(edgeId: string): string {
    const edge = layout.edges.find((item) => item.id === edgeId);
    if (!edge || isDimmed(edge.toId) || isDimmed(edge.fromId)) return 'edge dimmed';
    return 'edge';
  }

  function sideClass(eventId: string): string {
    if (!interval) return '';
    return `side-${sideOf(interval, eventId)}`;
  }

  function handleNodeClick(eventId: string, event: MouseEvent) {
    timelineStore.selectEvent(eventId);
    if (event.shiftKey) {
      timelineStore.pickCompareEndpoint(eventId);
    }
  }
</script>

<div class="canvas-wrap">
  {#if filteredEvents.length === 0}
    <div class="empty">没有匹配的事件，尝试调整筛选条件。</div>
  {/if}
    <div class="canvas" style={`width:${layout.width}px;height:${layout.height}px`}>
    <svg width={layout.width} height={layout.height} class="edge-layer">
      {#each layout.edges as edge (edge.id)}
        <path
          d={edge.path}
          class={edgeClass(edge.id) + (edge.isMergeParent ? ' merge-parent' : '')}
        />
      {/each}
    </svg>

    {#each layout.nodes as node (node.id)}
      {@const event = timelineStore.doc.events[node.id]}
      <div
        class="node-slot"
        class:dimmed={isDimmed(node.id)}
        style={`left:${node.x}px;top:${node.y}px;width:${NODE_WIDTH}px;height:${NODE_HEIGHT}px`}
      >
        <button
          type="button"
          class={`node-card ${sideClass(node.id)}`}
          class:selected={timelineStore.selectedEventId === node.id}
          class:endpoint-a={timelineStore.compareA === node.id}
          class:endpoint-b={timelineStore.compareB === node.id}
          onclick={(event) => handleNodeClick(node.id, event)}
        >
          <EventNode {event} />
        </button>
      </div>
    {/each}
  </div>
</div>

<div class="hint">
  点击节点查看详情 · <kbd>Shift</kbd>+点击选择比较端点（选两个）·
  合并事件显示两条父连线，虚线为第二来源分支
</div>

<style>
  .canvas-wrap {
    position: relative;
    padding: 8px;
  }

  .canvas {
    position: relative;
  }

  .edge-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .edge {
    fill: none;
    stroke: #475569;
    stroke-width: 2;
    transition: opacity 0.15s, stroke 0.15s;
  }

  .edge.merge-parent {
    stroke-dasharray: 6 5;
    stroke: #a78bfa;
  }

  .edge.dimmed {
    opacity: 0.12;
  }

  .node-slot {
    position: absolute;
    transition: opacity 0.15s;
  }

  .node-slot.dimmed {
    opacity: 0.18;
  }

  .node-card {
    width: 100%;
    height: 100%;
    display: block;
    text-align: left;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 10px 12px;
    cursor: pointer;
    overflow: hidden;
    font: inherit;
    color: inherit;
    transition: border-color 0.15s, box-shadow 0.15s, transform 0.08s;
  }

  .node-card:hover {
    border-color: var(--accent);
    transform: translateY(-1px);
  }

  .node-card.selected {
    border-color: var(--accent);
    box-shadow: 0 0 0 2px var(--accent-soft);
  }

  .node-card.endpoint-a {
    box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.6);
  }

  .node-card.endpoint-b {
    box-shadow: 0 0 0 2px rgba(244, 114, 182, 0.6);
  }

  .node-card.side-onlyA {
    border-left: 4px solid var(--only-a);
  }

  .node-card.side-onlyB {
    border-left: 4px solid var(--only-b);
  }

  .node-card.side-common {
    border-left: 4px solid var(--common);
  }

  .empty {
    padding: 40px;
    text-align: center;
    color: var(--muted);
  }

  .hint {
    position: sticky;
    bottom: 0;
    padding: 8px 16px;
    font-size: 12px;
    color: var(--muted);
    background: rgba(15, 23, 42, 0.9);
    border-top: 1px solid var(--border);
  }

  kbd {
    background: var(--panel-2);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 1px 5px;
    font-size: 11px;
  }
</style>
