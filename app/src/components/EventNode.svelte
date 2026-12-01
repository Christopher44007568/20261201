<script lang="ts">
  import { EVENT_LABELS, type TimelineEvent } from '../lib/core/types';
  import { timelineStore } from '../lib/stores/timelineStore.svelte';

  let { event }: { event: TimelineEvent } = $props();

  const icon: Record<string, string> = {
    create: '✚',
    edit: '✎',
    merge: '⑂',
    comment: '💬',
    revert: '↩',
    restore: '♺'
  };

  const time = $derived(
    new Date(event.timestamp).toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    })
  );

  const branch = $derived(timelineStore.doc.branches[event.branchId]);
  const parentTitles = $derived(
    event.parentIds.map((id) => timelineStore.doc.events[id]?.title ?? id)
  );
</script>

<div class="node" style={`--branch:${branch?.color ?? '#888'}`}>
  <div class="node-head">
    <span class="type-badge type-{event.type}">{icon[event.type]} {EVENT_LABELS[event.type]}</span>
    <span class="seq muted">#{event.seq}</span>
  </div>
  <div class="title" title={event.title}>{event.title}</div>
  <div class="node-foot">
    <span class="branch-tag" style={`color:${branch?.color}`}>{branch?.name}</span>
    <span class="muted time">{time}</span>
  </div>
  {#if event.type === 'merge'}
    <div class="meta merge-meta">
      双向来源：{parentTitles.join(' ＋ ')}
      {#if event.conflict}<span class="conflict">有冲突</span>{/if}
    </div>
  {/if}
  {#if event.type === 'revert'}
    <div class="meta">回退目标：{timelineStore.doc.events[event.revertTargetId ?? '']?.title ?? '—'}</div>
  {/if}
  {#if event.type === 'restore'}
    <div class="meta">恢复来源：{timelineStore.doc.events[event.restoredFromId ?? '']?.title ?? '—'}</div>
  {/if}
</div>

<style>
  .node {
    display: flex;
    flex-direction: column;
    gap: 4px;
    height: 100%;
  }

  .node-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .type-badge {
    font-size: 11px;
    padding: 2px 7px;
    border-radius: 999px;
    border: 1px solid var(--border);
    white-space: nowrap;
  }

  .type-revert {
    color: #fca5a5;
    border-color: rgba(239, 68, 68, 0.5);
    background: rgba(239, 68, 68, 0.12);
  }

  .type-restore {
    color: #6ee7b7;
    border-color: rgba(16, 185, 129, 0.5);
    background: rgba(16, 185, 129, 0.12);
  }

  .type-merge {
    color: #c4b5fd;
    border-color: rgba(139, 92, 246, 0.5);
    background: rgba(139, 92, 246, 0.14);
  }

  .title {
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .node-foot {
    display: flex;
    justify-content: space-between;
    font-size: 11px;
  }

  .meta {
    font-size: 11px;
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .merge-meta {
    color: #c4b5fd;
  }

  .conflict {
    color: var(--warn);
    margin-left: 6px;
    font-weight: 700;
  }
</style>
