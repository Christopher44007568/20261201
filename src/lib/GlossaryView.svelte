<script lang="ts">
  import { store } from './store.svelte';
  import { BRANCH_LABELS } from './types';
  import { applyTermToEntry, findAffectedEntries, type AffectedEntry } from './glossary';
  import { glossaryPending } from './pending.svelte';

  let editingId = $state<string | null>(null);
  let form = $state({ zh: '', en: '', note: '' });
  let pending = $derived(glossaryPending.current);

  function startEdit(id: string | null) {
    editingId = id;
    const term = id ? store.state.glossary.find((t) => t.id === id) : null;
    form = term ? { zh: term.zh, en: term.en, note: term.note } : { zh: '', en: '', note: '' };
  }

  function saveTerm() {
    if (!form.zh.trim() && !form.en.trim()) return;
    if (editingId) {
      const old = store.state.glossary.find((t) => t.id === editingId);
      if (!old) return;
      const changed = old.zh !== form.zh || old.en !== form.en;
      store.updateTerm({ ...old, ...form });
      if (changed) {
        const affected = findAffectedEntries(store.state, old.zh, old.en);
        glossaryPending.current = {
          termId: old.id,
          oldZh: old.zh,
          oldEn: old.en,
          newZh: form.zh,
          newEn: form.en,
          affected,
          applied: new Set(),
        };
      }
    } else {
      store.addTerm({ id: crypto.randomUUID(), ...form });
    }
    editingId = null;
  }

  function keyOf(a: AffectedEntry) {
    return `${a.source}:${a.entryId}`;
  }

  /** 仅在用户点击该条目的确认按钮后执行，绝不批量改稿 */
  function applyOne(a: AffectedEntry) {
    if (!pending) return;
    const { oldZh, oldEn, newZh, newEn } = pending;
    if (a.source === 'published') {
      const base = store.effectiveEntry(store.activeBranch, a.entryId);
      store.saveDraft(store.activeBranch, applyTermToEntry(base, oldZh, newZh, oldEn, newEn));
    } else {
      const draft = store.draftOf(a.source, a.entryId);
      if (draft) {
        store.saveDraft(a.source, applyTermToEntry(draft.entry, oldZh, newZh, oldEn, newEn));
        store.uncommitDraft(a.source, a.entryId);
      }
    }
    pending.applied = new Set([...pending.applied, keyOf(a)]);
  }

  function sourceLabel(source: AffectedEntry['source']): string {
    return source === 'published' ? '已发布' : BRANCH_LABELS[source];
  }
</script>

<div class="glossary">
  <h2>材质术语表</h2>

  <table>
    <thead>
      <tr><th>中文术语</th><th>英文译法</th><th>备注</th><th></th></tr>
    </thead>
    <tbody>
      {#each store.state.glossary as term}
        <tr>
          <td>{term.zh}</td>
          <td>{term.en}</td>
          <td>{term.note}</td>
          <td class="ops">
            <button onclick={() => startEdit(term.id)}>编辑</button>
            <button class="danger" onclick={() => store.removeTerm(term.id)}>删除</button>
          </td>
        </tr>
      {/each}
    </tbody>
  </table>

  <div class="term-form">
    <h3>{editingId ? '编辑术语' : '新增术语'}</h3>
    <div class="row">
      <input placeholder="中文术语" bind:value={form.zh} />
      <input placeholder="英文译法" bind:value={form.en} />
      <input placeholder="备注" bind:value={form.note} />
    </div>
    <div class="row">
      <button class="primary" onclick={saveTerm}>{editingId ? '保存变更' : '添加'}</button>
      {#if editingId}<button onclick={() => (editingId = null)}>取消</button>{/if}
      <button onclick={() => startEdit(null)}>清空表单</button>
    </div>
  </div>

  {#if pending}
    <div class="affected">
      <h3>术语变更影响确认</h3>
      <p class="desc">
        「{pending.oldZh} / {pending.oldEn}」→「{pending.newZh} / {pending.newEn}」。
        以下仅列出实际包含旧术语的条目；请逐条确认，系统不会批量改稿。
      </p>
      {#if pending.affected.length === 0}
        <p class="none">没有条目使用该术语，无需处理。</p>
      {/if}
      <ul>
        {#each pending.affected as a}
          {@const key = keyOf(a)}
          <li class:done={pending.applied.has(key)}>
            <span class="who">{sourceLabel(a.source)}</span>
            <strong>{a.entryId}</strong>
            <span class="hits">
              {#each a.hits as hit}{hit.field} ×{hit.count} {/each}
            </span>
            {#if pending.applied.has(key)}
              <span class="badge ok">已应用</span>
            {:else}
              <button onclick={() => applyOne(a)}>确认应用到该条目</button>
            {/if}
          </li>
        {/each}
      </ul>
      <button onclick={() => (glossaryPending.current = null)}>关闭（未确认的条目保持原文）</button>
    </div>
  {/if}
</div>

<style>
  .glossary {
    max-width: 860px;
    margin: 0 auto;
    padding: 24px;
    width: 100%;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    background: var(--panel);
  }
  th,
  td {
    border: 1px solid var(--line);
    padding: 8px 10px;
    text-align: left;
    font-size: 14px;
  }
  th {
    background: var(--accent-soft);
  }
  .ops {
    white-space: nowrap;
  }
  .ops button {
    margin-right: 6px;
  }
  .term-form {
    margin-top: 20px;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 16px;
  }
  .term-form h3,
  .affected h3 {
    margin: 0 0 10px;
    font-size: 15px;
  }
  .row {
    display: flex;
    gap: 10px;
    margin-bottom: 10px;
  }
  .affected {
    margin-top: 20px;
    border: 1px solid var(--accent);
    background: var(--accent-soft);
    border-radius: 8px;
    padding: 16px;
  }
  .desc {
    font-size: 13px;
  }
  .none {
    color: var(--muted);
  }
  ul {
    list-style: none;
    padding: 0;
  }
  li {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 0;
    border-bottom: 1px dashed var(--line);
  }
  li.done {
    opacity: 0.6;
  }
  .who {
    font-size: 12px;
    color: var(--muted);
    min-width: 56px;
  }
  .hits {
    font-size: 12px;
    color: var(--muted);
  }
</style>
