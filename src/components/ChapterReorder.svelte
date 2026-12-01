<script lang="ts">
  import type { Chapter } from '../lib/types';

  let {
    chapters,
    dirty,
    onmove,
    onpreview,
    onreset
  }: {
    chapters: Chapter[];
    dirty: boolean;
    onmove: (fromIndex: number, toIndex: number) => void;
    onpreview: () => void;
    onreset: () => void;
  } = $props();

  let draggingId = $state<string | null>(null);
  let dragOverId = $state<string | null>(null);

  function handleDrop(targetId: string): void {
    if (!draggingId || draggingId === targetId) {
      draggingId = null;
      dragOverId = null;
      return;
    }
    const from = chapters.findIndex((chapter) => chapter.id === draggingId);
    const to = chapters.findIndex((chapter) => chapter.id === targetId);
    if (from >= 0 && to >= 0) {
      onmove(from, to);
    }
    draggingId = null;
    dragOverId = null;
  }
</script>

<section class="sidebar-section reorder-panel" aria-labelledby="reorder-title">
  <div class="sidebar-heading">
    <div>
      <p class="eyebrow">Structure</p>
      <h2 id="reorder-title">章节顺序</h2>
    </div>
    <span class="count-badge">{chapters.length}</span>
  </div>

  <p class="reorder-hint">拖动整章，或使用按钮移动。子章节会随所属章节一起移动。</p>

  {#if chapters.length > 1}
    <ol class="chapter-list" aria-label="可排序章节列表">
      {#each chapters as chapter, index (chapter.id)}
        <li
          class="chapter-item"
          class:dragging={draggingId === chapter.id}
          class:drag-over={dragOverId === chapter.id}
          draggable="true"
          ondragstart={(event) => {
            draggingId = chapter.id;
            event.dataTransfer?.setData('text/plain', chapter.id);
            if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
          }}
          ondragover={(event) => {
            event.preventDefault();
            dragOverId = chapter.id;
            if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
          }}
          ondragleave={() => {
            if (dragOverId === chapter.id) dragOverId = null;
          }}
          ondrop={(event) => {
            event.preventDefault();
            handleDrop(chapter.id);
          }}
          ondragend={() => {
            draggingId = null;
            dragOverId = null;
          }}
        >
          <span class="drag-grip" aria-hidden="true">
            <i></i><i></i><i></i><i></i><i></i><i></i>
          </span>
          <span class="chapter-index" aria-hidden="true">
            {String(index + 1).padStart(2, '0')}
          </span>
          <span class="chapter-main">
            <span class="chapter-title">{chapter.title}</span>
            <span class="chapter-meta">
              原编号 {chapter.number}
              {#if chapter.empty}<em>空章节</em>{/if}
            </span>
          </span>
          <span class="chapter-actions">
            <button
              type="button"
              aria-label={`上移章节：${chapter.title}`}
              title="上移"
              disabled={index === 0}
              onclick={() => onmove(index, index - 1)}
            >↑</button>
            <button
              type="button"
              aria-label={`下移章节：${chapter.title}`}
              title="下移"
              disabled={index === chapters.length - 1}
              onclick={() => onmove(index, index + 1)}
            >↓</button>
          </span>
        </li>
      {/each}
    </ol>
  {:else}
    <p class="sidebar-empty">
      至少需要两个同级顶级章节才能调整顺序。
    </p>
  {/if}

  {#if dirty}
    <div class="pending-card" role="status">
      <span class="pulse-dot" aria-hidden="true"></span>
      <div>
        <strong>顺序草稿尚未提交</strong>
        <p>目录、引用与可访问名称仍保持原样。</p>
      </div>
    </div>
  {/if}

  <div class="reorder-actions">
    <button
      class="button secondary"
      type="button"
      disabled={!dirty}
      onclick={onreset}
    >还原顺序</button>
    <button
      class="button primary"
      type="button"
      disabled={!dirty}
      onclick={onpreview}
    >预览全部变化</button>
  </div>
</section>
