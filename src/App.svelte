<script lang="ts">
  import { initWorkspace } from './lib/workspace.svelte';
  import DocumentView from './lib/DocumentView.svelte';
  import QueuePanel from './lib/QueuePanel.svelte';
  import IssueInspector from './lib/IssueInspector.svelte';
  import AcceptancePanel from './lib/AcceptancePanel.svelte';

  const workspace = initWorkspace();
  void workspace.init();

  const ws = $derived(workspace.state);
  const charCount = $derived(ws.paragraphs.reduce((sum, paragraph) => sum + paragraph.text.length, 0));
  const totalIssues = $derived(ws.issues.length);
  const dirtyCount = $derived(Object.keys(ws.drafts).length);

  $effect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (workspace.store.hasUnsavedChanges()) {
        event.preventDefault();
        event.returnValue = '';
      }
      void workspace.flush();
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  });

  const typeStats = $derived.by(() => {
    const stats = { edit: 0, comment: 0, suggestion: 0 };
    for (const issue of ws.issues) stats[issue.type] += 1;
    return stats;
  });
  const canUndo = $derived(workspace.store.canUndo());
</script>

{#if !workspace.ready}
  <div class="boot">正在从本地 IndexedDB 载入工作区…</div>
{:else}
  <div class="shell">
    <header class="topbar">
      <div class="title">
        <h1>{ws.documentTitle}</h1>
        <span>{charCount.toLocaleString('zh-CN')} 字 · {ws.paragraphs.length} 段</span>
      </div>
      <div class="stats">
        <button
          class="stat undo"
          disabled={!canUndo}
          onclick={() => workspace.store.undo()}
          title="撤销最近一次变更"
        >
          ↶ 撤销
        </button>
        <span class="stat">编辑 {typeStats.edit}</span>
        <span class="stat">评论 {typeStats.comment}</span>
        <span class="stat">修订建议 {typeStats.suggestion}</span>
        <span class="stat">问题总数 {totalIssues}</span>
        <span class="stat strong">已处理 {ws.processedCount}</span>
        <span class="stat" class:danger={dirtyCount > 0}>
          {dirtyCount > 0 ? `未保存 ${dirtyCount} 段` : '全部已保存'}
        </span>
      </div>
    </header>
    <main class="layout">
      <DocumentView />
      <aside class="sidebar">
        <QueuePanel />
        <IssueInspector />
        <AcceptancePanel />
      </aside>
    </main>
  </div>
{/if}

<style>
  .boot {
    padding: 48px;
    text-align: center;
    color: var(--muted);
  }

  .shell {
    height: 100vh;
    display: flex;
    flex-direction: column;
  }

  .topbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    padding: 8px 16px;
    background: var(--panel);
    border-bottom: 1px solid var(--line);
    flex-wrap: wrap;
  }

  .title {
    display: flex;
    align-items: baseline;
    gap: 12px;
  }

  h1 {
    font-size: 16px;
    margin: 0;
  }

  .title span {
    color: var(--muted);
    font-size: 12px;
  }

  .stats {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }

  .stat {
    font-size: 12px;
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 2px 10px;
  }

  .stat.strong {
    background: var(--accent-soft);
    color: var(--accent);
    border-color: transparent;
  }

  .stat.danger {
    color: var(--danger);
    border-color: #f3c6c6;
  }

  .layout {
    flex: 1;
    min-height: 0;
    display: flex;
  }

  .sidebar {
    width: 380px;
    min-width: 320px;
    border-left: 1px solid var(--line);
    background: var(--panel);
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
</style>
