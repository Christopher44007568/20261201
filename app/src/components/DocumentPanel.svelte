<script lang="ts">
  import { diffLines, splitLines } from '../lib/core/diff';
  import { EVENT_LABELS, type TimelineEvent } from '../lib/core/types';
  import { timelineStore } from '../lib/stores/timelineStore.svelte';

  let { mode }: { mode: 'doc' | 'detail' } = $props();

  const head = $derived(timelineStore.currentHead);
  let draft = $state('');
  let editTitle = $state('内容修改');
  let commentText = $state('');
  let restoreName = $state('');
  let lastHeadId = $state('');

  $effect(() => {
    if (lastHeadId !== head.id) {
      lastHeadId = head.id;
      draft = head.snapshot;
    }
  });

  const selected: TimelineEvent | undefined = $derived(
    timelineStore.selectedEventId
      ? timelineStore.doc.events[timelineStore.selectedEventId]
      : undefined
  );

  const parentEvent = $derived(
    selected && selected.parentIds.length > 0
      ? timelineStore.doc.events[selected.parentIds[0]]
      : undefined
  );

  const diffOps = $derived(
    selected && parentEvent
      ? diffLines(splitLines(parentEvent.snapshot), splitLines(selected.snapshot))
      : []
  );

  const dirty = $derived(draft !== head.snapshot);

  function saveEdit() {
    if (!dirty) return;
    timelineStore.saveEdit(draft, editTitle.trim() || '内容修改');
  }

  function saveComment() {
    const note = commentText.trim();
    if (!note) return;
    timelineStore.saveComment(note);
    commentText = '';
  }

  function doRevert() {
    if (!selected || selected.type === 'create') return;
    if (confirm(`回退「${selected.title}」？将在当前分支追加一个回退事件，原时间线保留。`)) {
      timelineStore.revert(selected.id);
    }
  }

  function doRestore() {
    if (!selected) return;
    const name = restoreName.trim() || `restore-${selected.seq}`;
    timelineStore.restoreAsBranch(selected.id, name);
    restoreName = '';
  }
</script>

{#if mode === 'doc'}
  <div class="pane">
    <div class="pane-head">
      <h2>{timelineStore.doc.branches[timelineStore.currentBranchId].name} 分支文档</h2>
      <span class="muted">末端：{head.title}</span>
    </div>
    <label class="field-label" for="edit-title">修改说明</label>
    <input id="edit-title" bind:value={editTitle} placeholder="本次修改的标题" />
    <label class="field-label" for="doc-draft">文档内容</label>
    <textarea id="doc-draft" bind:value={draft} spellcheck="false"></textarea>
    <div class="row">
      <button class="primary" disabled={!dirty} onclick={saveEdit}>提交修改事件</button>
      <button class="ghost" onclick={() => (draft = head.snapshot)}>放弃改动</button>
    </div>

    <hr />
    <label class="field-label" for="comment-text">新增批注（不改动文档）</label>
    <textarea id="comment-text" bind:value={commentText} class="comment-box" placeholder="批注内容…"></textarea>
    <button class="primary" disabled={!commentText.trim()} onclick={saveComment}>提交批注事件</button>
  </div>
{:else if selected}
  <div class="pane">
    <div class="pane-head">
      <h2>{selected.title}</h2>
      <span class="chip type-{selected.type}">{EVENT_LABELS[selected.type]}</span>
    </div>
    <div class="kv"><span>序号</span><span>#{selected.seq}</span></div>
    <div class="kv">
      <span>所属分支</span>
      <span style={`color:${timelineStore.doc.branches[selected.branchId].color}`}>
        {timelineStore.doc.branches[selected.branchId].name}
      </span>
    </div>
    <div class="kv"><span>时间</span><span>{new Date(selected.timestamp).toLocaleString('zh-CN')}</span></div>
    <div class="kv"><span>父节点数</span><span>{selected.parentIds.length}</span></div>

    {#if selected.note}
      <div class="note-box">{selected.note}</div>
    {/if}
    {#if selected.type === 'merge'}
      <div class="info-box">
        <div>合并来源（双向）：</div>
        {#each selected.parentIds as pid (pid)}
          <div>· {timelineStore.doc.events[pid]?.title}</div>
        {/each}
        {#if selected.conflict}
          <div class="warn">该合并存在冲突，已在快照中插入冲突标记。</div>
        {/if}
      </div>
    {/if}
    {#if selected.type === 'revert'}
      <div class="info-box revert-info">
        回退目标：{timelineStore.doc.events[selected.revertTargetId ?? '']?.title}
        <div class="muted">回退是独立事件类型，不会被记为普通修改。</div>
      </div>
    {/if}

    <h3>相对父节点的差异</h3>
    <div class="diff-box">
      {#each diffOps as op, i (i)}
        {#each op.lines as line, j (`${i}-${j}`)}
          <div class="diff-line diff-{op.type}">
            <span class="marker">{op.type === 'equal' ? ' ' : op.type === 'add' ? '+' : '-'}</span>
            <span>{line || ' '}</span>
          </div>
        {/each}
      {/each}
      {#if diffOps.length === 0}
        <div class="muted">无文本差异（如批注事件）。</div>
      {/if}
    </div>

    <h3>快照内容</h3>
    <pre class="snapshot">{selected.snapshot}</pre>

    <div class="actions">
      {#if selected.type !== 'create'}
        <button class="danger" onclick={doRevert}>↩ 回退此事件（追加 revert）</button>
      {/if}
      <div class="restore-row">
        <input bind:value={restoreName} placeholder="新分支名称" />
        <button class="primary" onclick={doRestore}>♺ 从此事件恢复为新分支</button>
      </div>
      <button
        class="ghost"
        onclick={() => timelineStore.pickCompareEndpoint(selected.id)}
      >
        {timelineStore.compareA === selected.id ? '已选为端点 A' : '设为比较端点'}
      </button>
    </div>
  </div>
{:else}
  <div class="pane muted">请在时间线中选择一个事件。</div>
{/if}

<style>
  .pane {
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .pane-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }

  .pane-head h2 {
    font-size: 15px;
  }

  .field-label {
    font-size: 12px;
    color: var(--muted);
    margin-top: 4px;
  }

  .comment-box {
    min-height: 90px;
  }

  .row {
    display: flex;
    gap: 8px;
  }

  hr {
    width: 100%;
    border: none;
    border-top: 1px solid var(--border);
    margin: 8px 0;
  }

  .kv {
    display: flex;
    justify-content: space-between;
    font-size: 13px;
    padding: 4px 0;
    border-bottom: 1px dashed rgba(51, 65, 85, 0.6);
  }

  .note-box,
  .info-box {
    background: var(--panel-2);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 10px;
    font-size: 13px;
  }

  .revert-info {
    border-color: rgba(239, 68, 68, 0.4);
  }

  .warn {
    color: var(--warn);
    margin-top: 6px;
  }

  h3 {
    font-size: 13px;
    margin-top: 10px;
    color: var(--muted);
  }

  .diff-box {
    background: #0b1220;
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 8px;
    max-height: 220px;
    overflow: auto;
    font-family: ui-monospace, monospace;
    font-size: 12px;
  }

  .diff-line {
    display: flex;
    gap: 8px;
    white-space: pre-wrap;
    word-break: break-all;
  }

  .marker {
    width: 12px;
    flex: none;
    color: var(--muted);
  }

  .diff-add {
    background: rgba(16, 185, 129, 0.15);
  }

  .diff-remove {
    background: rgba(239, 68, 68, 0.15);
  }

  .snapshot {
    background: #0b1220;
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 10px;
    font-size: 12px;
    max-height: 180px;
    overflow: auto;
    white-space: pre-wrap;
    margin: 0;
  }

  .actions {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 12px;
  }

  .restore-row {
    display: flex;
    gap: 8px;
  }
</style>
