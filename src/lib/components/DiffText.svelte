<script lang="ts">
  import { charDiff } from '../text';
  import type { Paragraph } from '../types';

  export let oldParagraph: Paragraph | null;
  export let newParagraph: Paragraph | null;

  $: segments =
    oldParagraph && newParagraph ? charDiff(oldParagraph.text, newParagraph.text) : null;
</script>

{#if segments}
  {@html segments
    .map((segment) => {
      const escaped = segment.text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      if (segment.type === 'insert') return `<ins>${escaped}</ins>`;
      if (segment.type === 'delete') return `<del>${escaped}</del>`;
      return escaped;
    })
    .join('')}
{:else if newParagraph}
  <span class="cell-text">{newParagraph.text}</span>
{:else if oldParagraph}
  <span class="cell-text">{oldParagraph.text}</span>
{:else}
  <span class="cell-empty">—</span>
{/if}
