<script lang="ts">
  import { store } from './lib/store.svelte';
  import { BRANCH_LABELS, type BranchId } from './lib/types';
  import EntryList from './lib/EntryList.svelte';
  import EntryEditor from './lib/EntryEditor.svelte';
  import DiffView from './lib/DiffView.svelte';
  import GlossaryView from './lib/GlossaryView.svelte';
  import { glossaryPending } from './lib/pending.svelte';

  type View = 'edit' | 'diff' | 'glossary';
  let view = $state<View>('edit');
  let selectedId = $state<string | null>(store.entryIds()[0] ?? null);

  const branches: BranchId[] = ['edit', 'review'];

  function selectEntry(id: string) {
    selectedId = id;
    view = 'edit';
  }
</script>

<div class="app">
  <header>
    <div class="brand">
      <h1>展览标签编辑审查台</h1>
      <span class="hint">纯本地数据 · 不连接任何后端</span>
    </div>
    <nav class="views">
      <button class:active={view === 'edit'} onclick={() => (view = 'edit')}>条目编辑</button>
      <button class:active={view === 'diff'} onclick={() => (view = 'diff')}>对比与发布</button>
      <button class:active={view === 'glossary'} onclick={() => (view = 'glossary')}>
        材质术语表{#if glossaryPending.current}<span class="dot" title="有待确认的术语变更"></span>{/if}
      </button>
    </nav>
    <div class="branch-switch" role="group" aria-label="工作分支">
      {#each branches as branch}
        <button
          class:active={store.activeBranch === branch}
          onclick={() => store.setActiveBranch(branch)}
        >
          {BRANCH_LABELS[branch]}
        </button>
      {/each}
    </div>
  </header>

  <main>
    {#if view === 'glossary'}
      <GlossaryView />
    {:else}
      <aside>
        <EntryList {selectedId} onSelect={selectEntry} />
      </aside>
      <section class="content">
        {#if selectedId}
          {#if view === 'edit'}
            <EntryEditor entryId={selectedId} />
          {:else}
            <DiffView entryId={selectedId} />
          {/if}
        {:else}
          <p class="empty">请选择或新建一个条目。</p>
        {/if}
      </section>
    {/if}
  </main>
</div>
