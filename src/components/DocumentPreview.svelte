<script lang="ts">
  import { renderBlockBody } from '../lib/renderer';
  import type { DocumentIndex } from '../lib/types';

  let {
    index,
    activeId = '',
    oncopied
  }: {
    index: DocumentIndex;
    activeId?: string;
    oncopied?: (message: string) => void;
  } = $props();

  const headingByBlock = $derived(
    new Map(index.headings.map((heading) => [heading.blockIndex, heading]))
  );

  async function copyAnchor(id: string): Promise<void> {
    const url = new URL(window.location.href);
    url.hash = id;
    try {
      await navigator.clipboard.writeText(url.toString());
      oncopied?.(`已复制锚点 #${id}`);
    } catch {
      oncopied?.(`锚点：${url.toString()}`);
    }
  }
</script>

<article class="document-preview" aria-label="文档预览">
  {#each index.blocks as block (block.index)}
    {#if block.kind === 'preamble' && block.body.trim()}
      <div class="preamble-body">
        {@html renderBlockBody(block, index)}
      </div>
    {:else if block.kind === 'section'}
      {@const heading = headingByBlock.get(block.index)}
      {#if heading}
        <section
          class="preview-section"
          class:is-empty={heading.empty}
          class:is-active={activeId === heading.id}
          data-heading-section={heading.id}
          aria-labelledby={`${heading.id}-label`}
        >
          <div class="heading-row" data-level={heading.level}>
            <svelte:element
              this={`h${heading.level}`}
              id={heading.id}
              class="doc-heading"
              data-heading-id={heading.id}
              tabindex="-1"
              aria-label={heading.accessibleName}
            >
              <span class="heading-number" aria-hidden="true">{heading.number}</span>
              <span id={`${heading.id}-label`}>{heading.title}</span>
              {#if heading.empty}
                <span class="empty-pill">空章节</span>
              {/if}
            </svelte:element>
            <button
              class="anchor-chip"
              type="button"
              aria-label={`复制章节 ${heading.number} ${heading.title} 的链接`}
              title={`复制链接 #${heading.id}`}
              onclick={() => copyAnchor(heading.id)}
            >
              #{heading.id}
            </button>
          </div>
          {#if block.body.trim()}
            <div class="preview-body">
              {@html renderBlockBody(block, index)}
            </div>
          {:else}
            <p class="empty-section-note">
              该章节没有正文，但标题锚点仍可被目录和内部链接访问。
            </p>
          {/if}
        </section>
      {/if}
    {/if}
  {/each}
</article>
