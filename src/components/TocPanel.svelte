<script lang="ts">
  import type { DocumentIndex } from '../lib/types';

  let {
    index,
    activeId = '',
    onnavigate
  }: {
    index: DocumentIndex;
    activeId?: string;
    onnavigate: (id: string) => void;
  } = $props();

  let query = $state('');
  const normalizedQuery = $derived(query.trim().toLocaleLowerCase());
  const visibleToc = $derived(
    normalizedQuery
      ? index.toc.filter(
          (item) =>
            item.title.toLocaleLowerCase().includes(normalizedQuery) ||
            item.number.includes(normalizedQuery) ||
            item.id.toLocaleLowerCase().includes(normalizedQuery)
        )
      : index.toc
  );

  function navigate(event: MouseEvent, id: string): void {
    event.preventDefault();
    onnavigate(id);
  }
</script>

<section class="sidebar-section toc-panel" aria-labelledby="toc-title">
  <div class="sidebar-heading">
    <div>
      <p class="eyebrow">Navigation</p>
      <h2 id="toc-title">目录</h2>
    </div>
    <span class="count-badge">{index.toc.length}</span>
  </div>

  <label class="search-field">
    <span class="sr-only">筛选目录</span>
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="11" cy="11" r="6.5"></circle>
      <path d="m16 16 4 4"></path>
    </svg>
    <input bind:value={query} type="search" placeholder="筛选标题、编号或锚点" />
  </label>

  {#if visibleToc.length > 0}
    <nav class="toc-list" data-scroll-region="toc" aria-label="文档目录">
      {#each visibleToc as item (item.id)}
        <a
          class="toc-item"
          class:active={activeId === item.id}
          class:empty={item.empty}
          href={`#${item.id}`}
          style={`--toc-depth:${item.depth}`}
          aria-current={activeId === item.id ? 'location' : undefined}
          aria-label={item.accessibleName}
          onclick={(event) => navigate(event, item.id)}
        >
          <span class="toc-number">{item.number}</span>
          <span class="toc-title">{item.title}</span>
          {#if item.empty}<span class="empty-dot" title="空章节">空</span>{/if}
          <span class="toc-anchor" aria-hidden="true">#{item.id}</span>
        </a>
      {/each}
    </nav>
  {:else}
    <p class="sidebar-empty">没有匹配的标题。</p>
  {/if}

  <p class="sidebar-footnote">
    锚点由标题确定性地生成；旧锚点与显式 <code>{'{#id}'}</code> 优先保留。
  </p>
</section>
