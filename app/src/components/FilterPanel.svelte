<script lang="ts">
  import { ALL_EVENT_TYPES, EVENT_LABELS } from '../lib/core/types';
  import { timelineStore } from '../lib/stores/timelineStore.svelte';

  let newBranchName = $state('');

  const otherBranches = $derived(
    Object.values(timelineStore.doc.branches).filter(
      (branch) => branch.id !== timelineStore.currentBranchId
    )
  );

  const typeIcon: Record<string, string> = {
    create: '✚',
    edit: '✎',
    merge: '⑂',
    comment: '💬',
    revert: '↩',
    restore: '♺'
  };
</script>

<section class="panel-block">
  <h2>分支</h2>
  <div class="branch-list">
    {#each Object.values(timelineStore.doc.branches) as branch (branch.id)}
      <button
        class="branch-item"
        class:active={branch.id === timelineStore.currentBranchId}
        onclick={() => timelineStore.switchBranch(branch.id)}
      >
        <span class="dot" style={`background:${branch.color}`}></span>
        <span class="branch-name">{branch.name}</span>
        {#if branch.id === timelineStore.currentBranchId}
          <span class="chip">当前</span>
        {/if}
      </button>
    {/each}
  </div>

  <div class="create-branch">
    <input
      bind:value={newBranchName}
      placeholder="新分支名称"
      onkeydown={(event) => {
        if (event.key === 'Enter' && newBranchName.trim()) {
          timelineStore.createBranch(newBranchName.trim());
          newBranchName = '';
        }
      }}
    />
    <button
      class="primary"
      disabled={!newBranchName.trim()}
      onclick={() => {
        timelineStore.createBranch(newBranchName.trim());
        newBranchName = '';
      }}>
      从当前节点新建分支
    </button>
  </div>

  {#if otherBranches.length > 0}
    <div class="merge-box">
      <h3>合并来源分支到当前分支</h3>
      {#each otherBranches as branch (branch.id)}
        <button
          class="merge-btn"
          onclick={() => {
            if (confirm(`将「${branch.name}」合并进当前分支？冲突会在文档中标注。`)) {
              timelineStore.mergeFrom(branch.id);
            }
          }}
        >
          ⑂ 合并 {branch.name}
        </button>
      {/each}
    </div>
  {/if}
</section>

<section class="panel-block">
  <h2>事件类型筛选</h2>
  <div class="filter-grid">
    {#each ALL_EVENT_TYPES as type (type)}
      <label class="check">
        <input
          type="checkbox"
          checked={timelineStore.filter.types.has(type)}
          onchange={() => timelineStore.toggleTypeFilter(type)}
        />
        <span>{typeIcon[type]} {EVENT_LABELS[type]}</span>
      </label>
    {/each}
  </div>
</section>

<section class="panel-block">
  <h2>分支筛选</h2>
  <div class="filter-grid">
    {#each Object.values(timelineStore.doc.branches) as branch (branch.id)}
      <label class="check">
        <input
          type="checkbox"
          checked={timelineStore.filter.branchIds.has(branch.id)}
          onchange={() => timelineStore.toggleBranchFilter(branch.id)}
        />
        <span class="dot" style={`background:${branch.color}`}></span>
        <span>{branch.name}</span>
      </label>
    {/each}
  </div>
</section>

<section class="panel-block">
  <h2>关键词</h2>
  <input
    placeholder="搜索事件标题或批注"
    value={timelineStore.filter.text}
    oninput={(event) => timelineStore.setFilterText(event.currentTarget.value)}
  />
  <button class="ghost reset" onclick={() => timelineStore.resetFilter()}>清空全部筛选</button>
</section>

<style>
  .panel-block {
    padding: 16px;
    border-bottom: 1px solid var(--border);
  }

  h2 {
    font-size: 13px;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
    margin-bottom: 10px;
  }

  h3 {
    font-size: 12px;
    color: var(--muted);
    margin: 12px 0 6px;
  }

  .branch-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .branch-item {
    display: flex;
    align-items: center;
    gap: 8px;
    justify-content: flex-start;
    text-align: left;
    padding: 8px 10px;
  }

  .branch-item.active {
    border-color: var(--accent);
    background: var(--accent-soft);
  }

  .dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    display: inline-block;
    flex: none;
  }

  .branch-name {
    flex: 1;
  }

  .create-branch {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 10px;
  }

  .merge-box {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 6px;
  }

  .merge-btn {
    text-align: left;
    font-size: 13px;
  }

  .filter-grid {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .check {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    cursor: pointer;
  }

  .check input {
    width: auto;
  }

  .reset {
    margin-top: 8px;
    width: 100%;
  }
</style>
