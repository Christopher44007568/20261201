<script lang="ts">
  import { store, type PublishResult } from './store.svelte';
  import { BRANCH_LABELS, ENTRY_FIELDS, type BranchId, type Draft } from './types';

  let { entryId }: { entryId: string } = $props();

  let conflict = $state<{ branch: BranchId; draft: Draft } | null>(null);
  let publishedMsg = $state('');

  let published = $derived(store.state.published[entryId]);
  let editDraft = $derived(store.draftOf('edit', entryId));
  let reviewDraft = $derived(store.draftOf('review', entryId));

  function versionOf(branch: 'published' | BranchId) {
    if (branch === 'published') return published;
    return store.draftOf(branch, entryId)?.entry ?? published;
  }

  function differs(field: (typeof ENTRY_FIELDS)[number]['key']): boolean {
    const values = [published, versionOf('edit'), versionOf('review')].map((v) => v?.[field]);
    return values.some((v) => v !== values[0]);
  }

  function publish(branch: BranchId) {
    publishedMsg = '';
    const result: PublishResult = store.publishEntry(branch, entryId);
    if (result.ok) {
      conflict = null;
      publishedMsg = `已将${BRANCH_LABELS[branch]}的「${entryId}」发布为正式版本。`;
    } else if (result.conflict) {
      conflict = result.conflict;
    }
  }
</script>

<div class="diff">
  <h2>{entryId} · 分支对比</h2>

  {#if publishedMsg}
    <div class="notice info">{publishedMsg}</div>
  {/if}

  {#if conflict}
    <div class="notice">
      <strong>发布被阻止：</strong>{BRANCH_LABELS[conflict.branch]}存在该条目<strong>尚未提交</strong>的文本
      （更新于 {new Date(conflict.draft.updatedAt).toLocaleString()}）。为避免覆盖审查人的稿件，
      请先由对方提交或放弃该草稿，再执行发布。
      <div class="conflict-text">
        {#each ENTRY_FIELDS as field}
          {@const value = conflict.draft.entry[field.key]}
          {#if value && value !== published?.[field.key]}
            <p><em>{field.label}：</em>{value}</p>
          {/if}
        {/each}
      </div>
    </div>
  {/if}

  <table>
    <thead>
      <tr>
        <th>字段</th>
        <th>已发布</th>
        <th>
          编辑分支
          {#if editDraft}
            <span class="badge" class:warn={!editDraft.committed}>
              {editDraft.committed ? '已提交' : '未提交'}
            </span>
          {/if}
        </th>
        <th>
          审查分支
          {#if reviewDraft}
            <span class="badge" class:warn={!reviewDraft.committed}>
              {reviewDraft.committed ? '已提交' : '未提交'}
            </span>
          {/if}
        </th>
      </tr>
    </thead>
    <tbody>
      {#each ENTRY_FIELDS as field}
        <tr class:changed={differs(field.key)}>
          <td class="fname">{field.label}</td>
          <td>{versionOf('published')?.[field.key]}</td>
          <td>{versionOf('edit')?.[field.key]}</td>
          <td>{versionOf('review')?.[field.key]}</td>
        </tr>
      {/each}
    </tbody>
  </table>

  <div class="publish-bar">
    <span>逐项发布：</span>
    <button class="primary" disabled={!editDraft} onclick={() => publish('edit')}>
      发布编辑分支版本
    </button>
    <button class="primary" disabled={!reviewDraft} onclick={() => publish('review')}>
      发布审查分支版本
    </button>
    {#if !editDraft && !reviewDraft}
      <span class="hint">两个分支均无草稿，与已发布版本一致。</span>
    {/if}
  </div>
</div>

<style>
  h2 {
    margin: 0 0 16px;
    font-size: 20px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    background: var(--panel);
    border: 1px solid var(--line);
  }
  th,
  td {
    border: 1px solid var(--line);
    padding: 8px 10px;
    text-align: left;
    vertical-align: top;
    font-size: 14px;
    white-space: pre-wrap;
  }
  th {
    background: var(--accent-soft);
  }
  .fname {
    width: 90px;
    color: var(--muted);
  }
  tr.changed td {
    background: #fdf6e7;
  }
  .publish-bar {
    margin-top: 16px;
    display: flex;
    gap: 10px;
    align-items: center;
  }
  .hint {
    color: var(--muted);
    font-size: 13px;
  }
  .conflict-text {
    margin-top: 8px;
    font-size: 13px;
  }
  .conflict-text p {
    margin: 4px 0;
  }
  .conflict-text em {
    font-style: normal;
    color: var(--muted);
  }
</style>
