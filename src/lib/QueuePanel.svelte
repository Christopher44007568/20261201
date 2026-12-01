<script lang="ts">
  import { getWorkspace } from './workspace.svelte';
  import { ISSUE_TYPE_LABELS } from '../core/types';

  const workspace = getWorkspace();
  const ws = $derived(workspace.state);

  const queueIssues = $derived(
    ws.queue
      .map((id) => ws.issues.find((issue) => issue.id === id))
      .filter((issue): issue is NonNullable<typeof issue> => Boolean(issue))
  );

  const currentIndex = $derived(
    ws.activeIssueId ? ws.queue.indexOf(ws.activeIssueId) : -1
  );
  const canReturn = $derived(ws.returnStack.length > 0);
</script>

<section class="panel">
  <header>
    <h2>本地处理队列</h2>
    <span class="count">{ws.queue.length} 待处理</span>
  </header>
  <div class="actions">
    <button
      class="primary"
      disabled={ws.queue.length === 0}
      onclick={() => workspace.store.nextInQueue()}
    >
      下一个问题 →
    </button>
    <button
      disabled={!canReturn}
      onclick={() => workspace.store.returnToPrevious()}
      title="回到跳转前的段落、选区与滚动位置"
    >
      ← 返回原位（{ws.returnStack.length}）
    </button>
  </div>
  <ul class="queue">
    {#each queueIssues as issue, index (issue.id)}
      <li
        class="item"
        class:current={ws.activeIssueId === issue.id}
      >
        <button class="open" onclick={() => workspace.store.jumpToIssue(issue.id)}>
          <span class="order">{index + 1}</span>
          <span class="badge {issue.type}">{ISSUE_TYPE_LABELS[issue.type]}</span>
          <span class="title">{issue.title}</span>
          <span class="pid">{issue.paragraphId}</span>
        </button>
        <span class="row-actions">
          <button title="前移" disabled={index === 0} onclick={() => workspace.store.moveInQueue(issue.id, -1)}>↑</button>
          <button
            title="后移"
            disabled={index === queueIssues.length - 1}
            onclick={() => workspace.store.moveInQueue(issue.id, 1)}
          >↓</button>
          <button title="移出队列" onclick={() => workspace.store.removeFromQueue(issue.id)}>×</button>
        </span>
      </li>
    {:else}
      <li class="empty">队列已清空，所有问题均已处理或被移出。</li>
    {/each}
  </ul>
  <footer>
    <span>当前位置：{currentIndex >= 0 ? `第 ${currentIndex + 1} / ${ws.queue.length} 项` : '未定位'}</span>
    <button onclick={() => workspace.store.rebuildQueue()}>按问题列表重建队列</button>
  </footer>
</section>

<style>
  .panel {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  header {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    padding: 10px 12px 6px;
  }

  h2 {
    font-size: 14px;
    margin: 0;
  }

  .count {
    color: var(--muted);
    font-size: 12px;
  }

  .actions {
    display: flex;
    gap: 8px;
    padding: 0 12px 8px;
  }

  .actions button {
    flex: 1;
  }

  .queue {
    list-style: none;
    margin: 0;
    padding: 0 8px;
    overflow-y: auto;
    flex: 1;
    min-height: 120px;
  }

  .item {
    display: flex;
    align-items: center;
    gap: 4px;
    border-radius: 8px;
    margin-bottom: 4px;
  }

  .item.current {
    background: var(--accent-soft);
  }

  .open {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 6px;
    border: none;
    background: transparent;
    text-align: left;
    padding: 6px;
    min-width: 0;
  }

  .order {
    color: var(--muted);
    font-size: 12px;
    min-width: 18px;
  }

  .title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .pid {
    margin-left: auto;
    color: var(--muted);
    font-size: 11px;
  }

  .row-actions {
    display: flex;
    gap: 2px;
    padding-right: 6px;
  }

  .row-actions button {
    padding: 2px 6px;
  }

  .empty {
    color: var(--muted);
    padding: 16px 8px;
    list-style: none;
  }

  footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 8px 12px;
    border-top: 1px solid var(--line);
    color: var(--muted);
    font-size: 12px;
  }
</style>
