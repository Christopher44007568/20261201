<script lang="ts">
  import { store } from './store.svelte';

  let { selectedId, onSelect }: { selectedId: string | null; onSelect: (id: string) => void } =
    $props();

  let newId = $state('');
  let addError = $state('');

  function addEntry() {
    if (!store.addEntry(newId)) {
      addError = '编号为空或已存在';
      return;
    }
    onSelect(newId.trim());
    newId = '';
    addError = '';
  }
</script>

<div class="entry-list">
  <h2>条目</h2>
  <ul>
    {#each store.entryIds() as id}
      {@const entry = store.effectiveEntry(store.activeBranch, id)}
      {@const editDraft = store.draftOf('edit', id)}
      {@const reviewDraft = store.draftOf('review', id)}
      <li>
        <button
          class="entry-item"
          class:selected={selectedId === id}
          onclick={() => onSelect(id)}
        >
          <span class="id">{entry.id}</span>
          <span class="title">{entry.titleZh || '（未命名）'}</span>
          <span class="badges">
            {#if editDraft}
              <span class="badge" class:warn={!editDraft.committed}>
                编{editDraft.committed ? '·已提交' : '·未提交'}
              </span>
            {/if}
            {#if reviewDraft}
              <span class="badge" class:warn={!reviewDraft.committed}>
                审{reviewDraft.committed ? '·已提交' : '·未提交'}
              </span>
            {/if}
          </span>
        </button>
      </li>
    {/each}
  </ul>
  <div class="add">
    <input
      placeholder="新条目编号，如 EX-004"
      bind:value={newId}
      onkeydown={(e) => e.key === 'Enter' && addEntry()}
    />
    <button class="primary" onclick={addEntry}>新建</button>
    {#if addError}<p class="error">{addError}</p>{/if}
  </div>
</div>

<style>
  h2 {
    font-size: 14px;
    color: var(--muted);
    margin: 4px 0 10px;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .entry-item {
    display: block;
    width: 100%;
    text-align: left;
    border: 1px solid transparent;
    background: none;
    padding: 8px 10px;
    border-radius: 8px;
    margin-bottom: 4px;
  }
  .entry-item.selected {
    background: var(--accent-soft);
    border-color: var(--accent);
  }
  .entry-item .id {
    font-size: 12px;
    color: var(--muted);
    display: block;
  }
  .entry-item .title {
    display: block;
    margin: 2px 0;
  }
  .add {
    margin-top: 16px;
    display: grid;
    gap: 8px;
  }
  .error {
    color: var(--danger);
    font-size: 12px;
    margin: 0;
  }
</style>
