<script lang="ts">
  import { store } from './store.svelte';
  import { BRANCH_LABELS, ENTRY_FIELDS, emptyEntry, type LabelEntry } from './types';

  let { entryId }: { entryId: string } = $props();

  let form = $state<LabelEntry>(emptyEntry(''));
  let saved = $state(false);

  // 切换条目或分支时重新载入有效文本
  $effect(() => {
    form = { ...store.effectiveEntry(store.activeBranch, entryId) };
    saved = false;
  });

  let draft = $derived(store.draftOf(store.activeBranch, entryId));
  let foreign = $derived(store.foreignUncommitted(store.activeBranch, entryId));

  function save() {
    store.saveDraft(store.activeBranch, { ...form, id: entryId });
    saved = true;
  }
</script>

<div class="editor">
  <div class="head">
    <h2>{entryId} · {BRANCH_LABELS[store.activeBranch]}</h2>
    <span class="status">
      {#if draft}
        <span class="badge" class:warn={!draft.committed} class:ok={draft.committed}>
          {draft.committed ? '本分支已提交' : '本分支未提交'}
        </span>
      {:else}
        <span class="badge">与已发布一致</span>
      {/if}
    </span>
  </div>

  {#if foreign}
    <div class="notice">
      注意：{BRANCH_LABELS[store.activeBranch === 'edit' ? 'review' : 'edit']}存在该条目的未提交文本
      （更新于 {new Date(foreign.updatedAt).toLocaleString()}），发布将被阻止以免覆盖。
    </div>
  {/if}

  {#each ENTRY_FIELDS as field}
    <label class="field">
      <span>{field.label}</span>
      {#if field.key.startsWith('body')}
        <textarea bind:value={form[field.key]}></textarea>
      {:else}
        <input bind:value={form[field.key]} />
      {/if}
    </label>
  {/each}

  <div class="actions">
    <button class="primary" onclick={save}>保存到{BRANCH_LABELS[store.activeBranch]}</button>
    {#if draft && !draft.committed}
      <button onclick={() => store.commitDraft(store.activeBranch, entryId)}>提交（锁定）</button>
    {/if}
    {#if draft?.committed}
      <button onclick={() => store.uncommitDraft(store.activeBranch, entryId)}>撤回提交</button>
    {/if}
    {#if draft}
      <button class="danger" onclick={() => store.discardDraft(store.activeBranch, entryId)}>
        放弃草稿
      </button>
    {/if}
    {#if saved}<span class="saved">已保存 ✓</span>{/if}
  </div>
</div>

<style>
  .editor {
    max-width: 720px;
  }
  .head {
    display: flex;
    align-items: baseline;
    gap: 12px;
  }
  h2 {
    margin: 0 0 12px;
    font-size: 20px;
  }
  .actions {
    display: flex;
    gap: 10px;
    align-items: center;
    margin-top: 8px;
  }
  .saved {
    color: var(--ok);
    font-size: 13px;
  }
</style>
