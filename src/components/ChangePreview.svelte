<script lang="ts">
  import type { ReorderPreview } from '../lib/types';

  let {
    preview,
    open,
    onclose,
    oncommit
  }: {
    preview: ReorderPreview | null;
    open: boolean;
    onclose: () => void;
    oncommit: () => void;
  } = $props();

  let tab = $state<'toc' | 'references' | 'accessibility'>('toc');
  let onlyChanged = $state(false);

  const tocRows = $derived(
    preview
      ? preview.tocChanges.filter((change) => !onlyChanged || change.changed)
      : []
  );
  const referenceRows = $derived(
    preview
      ? preview.referenceChanges.filter((change) => !onlyChanged || change.changed)
      : []
  );
  const accessibilityRows = $derived(preview?.accessibilityChanges ?? []);

  function closeOnEscape(event: KeyboardEvent): void {
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      onclose();
    }
  }
</script>

<svelte:window onkeydown={closeOnEscape} />

{#if open && preview}
  <div
    class="modal-backdrop"
    role="presentation"
    onclick={(event) => {
      if (event.target === event.currentTarget) onclose();
    }}
  >
    <div
      class="change-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-title"
      tabindex="-1"
    >
      <header class="modal-header">
        <div>
          <p class="eyebrow">Pending commit</p>
          <h2 id="change-title">章节重排预览</h2>
          <p class="modal-subtitle">
            正文尚未修改。确认后目录、引用与可访问名称将一次性提交。
          </p>
        </div>
        <div class="change-summary" aria-label="变化数量">
          <strong>{preview.changedCount}</strong>
          <span>处结构变化</span>
        </div>
        <button class="icon-button close-button" type="button" aria-label="关闭预览" onclick={onclose}>
          ×
        </button>
      </header>

      <div class="modal-toolbar">
        <div class="tab-list" role="tablist" aria-label="预览类型">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'toc'}
            class:active={tab === 'toc'}
            onclick={() => (tab = 'toc')}
          >
            目录 <span>{preview.tocChanges.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'references'}
            class:active={tab === 'references'}
            onclick={() => (tab = 'references')}
          >
            正文引用 <span>{preview.referenceChanges.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'accessibility'}
            class:active={tab === 'accessibility'}
            onclick={() => (tab = 'accessibility')}
          >
            可访问名称 <span>{preview.accessibilityChanges.length}</span>
          </button>
        </div>
        {#if tab !== 'accessibility'}
          <label class="change-filter">
            <input bind:checked={onlyChanged} type="checkbox" />
            只看变化项
          </label>
        {/if}
      </div>

      <div class="change-content" role="tabpanel">
        {#if tab === 'toc'}
          <div class="change-table toc-change-table" role="table" aria-label="目录变化">
            <div class="change-row table-head" role="row">
              <span role="columnheader">位置</span>
              <span role="columnheader">编号</span>
              <span role="columnheader">标题与可访问名称</span>
            </div>
            {#each tocRows as change (change.id)}
              <div class="change-row" class:changed={change.changed} role="row">
                <span class="position-change" role="cell">
                  <b>{change.beforePosition ?? '—'}</b>
                  <i aria-hidden="true">→</i>
                  <b>{change.afterPosition ?? '—'}</b>
                </span>
                <span class="number-change" role="cell">
                  {change.beforeNumber} <i aria-hidden="true">→</i> {change.afterNumber}
                </span>
                <span class="name-change" role="cell">
                  <strong>{change.title}</strong>
                  <small>{change.afterAccessibleName}</small>
                  {#if change.changed}
                    <em>原：{change.beforeAccessibleName}</em>
                  {/if}
                </span>
              </div>
            {/each}
            {#if tocRows.length === 0}
              <p class="change-empty">没有需要显示的变化。</p>
            {/if}
          </div>
        {:else if tab === 'references'}
          <div class="reference-changes">
            {#each referenceRows as change (change.id)}
              <article class="reference-change" class:changed={change.changed}>
                <div class="reference-raw"><code>{change.raw}</code></div>
                <div class="reference-route">
                  <span>{change.beforeSource}</span>
                  <i aria-hidden="true">→</i>
                  <span>{change.afterSource}</span>
                </div>
                <p>{change.afterTarget}</p>
                {#if change.changed}
                  <small>原可访问名称：{change.beforeAccessibleName}</small>
                {/if}
                {#if !change.valid}
                  <span class="broken-badge">无法解析</span>
                {/if}
              </article>
            {/each}
            {#if referenceRows.length === 0}
              <p class="change-empty">没有需要显示的正文引用。</p>
            {/if}
          </div>
        {:else}
          <div class="accessibility-changes">
            {#each accessibilityRows as change (change.key)}
              <article class="accessibility-change">
                <span class="a11y-kind">{change.kind}</span>
                <div>
                  <del>{change.before}</del>
                  <span aria-hidden="true">→</span>
                  <ins>{change.after}</ins>
                </div>
              </article>
            {/each}
            {#if accessibilityRows.length === 0}
              <p class="change-empty">可访问名称没有变化。</p>
            {/if}
          </div>
        {/if}
      </div>

      <footer class="modal-footer">
        <p>提交后可随时撤销，并恢复编辑区、预览区与目录栏的滚动位置。</p>
        <div>
          <button class="button secondary" type="button" onclick={onclose}>继续调整</button>
          <button class="button primary commit-button" type="button" onclick={oncommit}>
            一次性提交全部变化
          </button>
        </div>
      </footer>
    </div>
  </div>
{/if}
