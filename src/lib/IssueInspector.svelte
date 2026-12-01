<script lang="ts">
  import { getWorkspace } from './workspace.svelte';
  import { ISSUE_TYPE_LABELS, type IssueType, type TextSelection } from '../core/types';

  const workspace = getWorkspace();
  const ws = $derived(workspace.state);
  const activeIssue = $derived(
    ws.activeIssueId ? ws.issues.find((issue) => issue.id === ws.activeIssueId) ?? null : null
  );

  let newType: IssueType = $state('comment');
  let newTitle = $state('');
  let newBody = $state('');
  let proposed = $state('');

  const activeParagraph = $derived(
    ws.activeParagraphId
      ? ws.paragraphs.find((paragraph) => paragraph.id === ws.activeParagraphId) ?? null
      : null
  );

  function describeSelection(selection: TextSelection | null): string {
    if (!selection) return '整段';
    return `字符 ${selection.start}–${selection.end}`;
  }

  function createIssue() {
    if (!activeParagraph || !newTitle.trim()) return;
    workspace.store.addIssue({
      type: newType,
      paragraphId: activeParagraph.id,
      selection: ws.activeSelection,
      title: newTitle.trim(),
      body: newBody.trim(),
      proposedText: newType === 'suggestion' ? proposed.trim() || null : null
    });
    newTitle = '';
    newBody = '';
    proposed = '';
  }
</script>

<section class="panel inspector">
  <h2>问题检查器</h2>
  {#if activeIssue}
    <div class="detail">
      <div class="row">
        <span class="badge {activeIssue.type}">{ISSUE_TYPE_LABELS[activeIssue.type]}</span>
        <span class="badge {activeIssue.status === 'resolved' ? 'resolved' : ''}">
          {activeIssue.status === 'resolved' ? '已处理' : '待处理'}
        </span>
      </div>
      <h3>{activeIssue.title}</h3>
      <p class="body">{activeIssue.body}</p>
      <dl>
        <div><dt>段落</dt><dd>{activeIssue.paragraphId}</dd></div>
        <div><dt>选区</dt><dd>{describeSelection(activeIssue.selection)}</dd></div>
        {#if activeIssue.resolvedAt}
          <div><dt>处理版本</dt><dd>v{activeIssue.resolvedParagraphVersion}</dd></div>
        {/if}
      </dl>
      {#if activeIssue.type === 'suggestion' && activeIssue.proposedText !== null}
        <blockquote class="proposed">建议文本：{activeIssue.proposedText}</blockquote>
      {/if}
      <div class="actions">
        {#if activeIssue.status === 'open'}
          {#if activeIssue.type === 'suggestion'}
            <button
              class="primary"
              onclick={() => workspace.store.adoptSuggestion(activeIssue.id)}
            >
              采纳建议并处理
            </button>
          {/if}
          <button class="primary" onclick={() => workspace.store.setIssueStatus(activeIssue.id, 'resolved')}>
            标记已处理
          </button>
        {:else}
          <button onclick={() => workspace.store.setIssueStatus(activeIssue.id, 'open')}>重新打开</button>
        {/if}
        <button onclick={() => workspace.store.removeFromQueue(activeIssue.id)}>移出当前队列</button>
      </div>
    </div>
  {:else}
    <p class="muted">从队列或段落标记中选择一个问题查看详情。</p>
  {/if}

  <div class="create">
    <h3>新建操作（作用于当前段落/选区）</h3>
    <p class="muted small">
      当前段落：{activeParagraph?.id ?? '未选择'} · 选区：{describeSelection(ws.activeSelection)}
    </p>
    <label>
      类型
      <select bind:value={newType}>
        <option value="edit">编辑</option>
        <option value="comment">评论</option>
        <option value="suggestion">修订建议</option>
      </select>
    </label>
    <label>标题 <input bind:value={newTitle} placeholder="例如：错别字 / 逻辑核查" /></label>
    <label>说明 <textarea bind:value={newBody} rows={3} placeholder="处理意见或评论内容"></textarea></label>
    {#if newType === 'suggestion'}
      <label>建议替换文本 <input bind:value={proposed} placeholder="采纳后写入选区的文本" /></label>
    {/if}
    <button class="primary" disabled={!activeParagraph || !newTitle.trim()} onclick={createIssue}>
      加入处理队列
    </button>
  </div>
</section>

<style>
  .inspector {
    display: flex;
    flex-direction: column;
    overflow-y: auto;
    padding: 10px 12px;
  }

  h2 {
    font-size: 14px;
    margin: 0 0 8px;
  }

  h3 {
    font-size: 13px;
    margin: 10px 0 4px;
  }

  .row {
    display: flex;
    gap: 6px;
  }

  .body {
    line-height: 1.7;
    margin: 4px 0;
  }

  dl {
    margin: 8px 0;
    font-size: 12px;
  }

  dl div {
    display: flex;
    gap: 8px;
    margin-bottom: 2px;
  }

  dt {
    color: var(--muted);
    min-width: 56px;
  }

  dd {
    margin: 0;
  }

  .proposed {
    margin: 8px 0;
    padding: 8px 10px;
    background: #f5f3ff;
    border-left: 3px solid var(--suggestion);
    border-radius: 4px;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .create {
    margin-top: 14px;
    border-top: 1px solid var(--line);
    padding-top: 10px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
    color: var(--muted);
  }

  input,
  textarea,
  select {
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 6px 8px;
    color: var(--ink);
    background: var(--panel);
  }

  .muted {
    color: var(--muted);
  }

  .small {
    font-size: 12px;
    margin: 0;
  }
</style>
