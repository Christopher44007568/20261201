<script lang="ts">
  import FilterPanel from './components/FilterPanel.svelte';
  import TimelineGraph from './components/TimelineGraph.svelte';
  import DocumentPanel from './components/DocumentPanel.svelte';
  import CompareBanner from './components/CompareBanner.svelte';
  import { timelineStore } from './lib/stores/timelineStore.svelte';

  let tab = $state<'doc' | 'detail'>('doc');
</script>

<div class="app-shell">
  <header class="topbar">
    <div class="brand">
      <span class="logo">⑂</span>
      <div>
        <h1>分支感知文档版本时间线</h1>
        <p class="muted">纯浏览器本地数据 · 无后端 / 无云存储 / 无账号</p>
      </div>
    </div>
    <div class="topbar-actions">
      <span class="chip">当前分支：{timelineStore.doc.branches[timelineStore.currentBranchId].name}</span>
      <button
        class="danger ghost"
        onclick={() => {
          if (confirm('确定重置为演示数据？当前本地修改将被清除。')) {
            timelineStore.resetAllData();
            tab = 'doc';
          }
        }}>
        重置演示数据
      </button>
    </div>
  </header>

  <CompareBanner />

  <main class="layout">
    <aside class="sidebar">
      <FilterPanel />
    </aside>

    <section class="timeline-pane">
      <TimelineGraph />
    </section>

    <aside class="inspector">
      <div class="tabs">
        <button class={tab === 'doc' ? 'primary' : ''} onclick={() => (tab = 'doc')}>
          文档编辑
        </button>
        <button class={tab === 'detail' ? 'primary' : ''} onclick={() => (tab = 'detail')}>
          事件详情
        </button>
      </div>
      <DocumentPanel mode={tab} />
    </aside>
  </main>
</div>

<style>
  .app-shell {
    display: flex;
    flex-direction: column;
    height: 100vh;
  }

  .topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 22px;
    border-bottom: 1px solid var(--border);
    background: rgba(15, 23, 42, 0.85);
    backdrop-filter: blur(8px);
  }

  .brand {
    display: flex;
    gap: 12px;
    align-items: center;
  }

  .logo {
    font-size: 28px;
    color: var(--accent);
  }

  .topbar h1 {
    font-size: 18px;
  }

  .topbar p {
    margin: 2px 0 0;
    font-size: 12px;
  }

  .topbar-actions {
    display: flex;
    gap: 10px;
    align-items: center;
  }

  .layout {
    flex: 1;
    display: grid;
    grid-template-columns: 260px minmax(420px, 1fr) 420px;
    min-height: 0;
  }

  .sidebar,
  .inspector {
    border-right: 1px solid var(--border);
    background: rgba(30, 41, 59, 0.55);
    min-height: 0;
    overflow: auto;
  }

  .inspector {
    border-right: none;
    border-left: 1px solid var(--border);
    display: flex;
    flex-direction: column;
  }

  .timeline-pane {
    min-width: 0;
    min-height: 0;
    overflow: auto;
    position: relative;
  }

  .tabs {
    display: flex;
    gap: 8px;
    padding: 12px;
    border-bottom: 1px solid var(--border);
  }

  .tabs button {
    flex: 1;
  }

  @media (max-width: 1100px) {
    .layout {
      grid-template-columns: 220px 1fr;
    }
    .inspector {
      grid-column: 1 / -1;
      border-left: none;
      border-top: 1px solid var(--border);
      max-height: 45vh;
    }
  }
</style>
