<script lang="ts">
  import type { ContractDoc, Hit } from '../lib/types';
  import { renderSection } from '../lib/highlight';

  export let doc: ContractDoc;
  export let hits: Hit[];

  $: marks = hits
    .map((hit) => ({ start: hit.start, end: hit.end, hit }))
    .sort((a, b) => a.start - b.start);
</script>

<div class="panel">
  <h3>{doc.name}</h3>
  <div class="legend muted">
    <span class="swatch pending" />待复核
    <span class="swatch confirmed" />已确认
    <span class="swatch fp" />误判
  </div>
  {#each doc.sections as section (section.index)}
    <section class="contract-section">
      <h4>{section.index}. {section.heading}</h4>
      {@html renderSection(section.content, section.start, marks)}
    </section>
  {/each}
</div>

<style>
  h3 {
    margin: 0 0 8px;
  }
  h4 {
    margin: 14px 0 6px;
    font-size: 14px;
  }
  .contract-section {
    line-height: 1.9;
  }
  .legend {
    font-size: 12px;
    display: flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 8px;
  }
  .swatch {
    display: inline-block;
    width: 12px;
    height: 12px;
    border-radius: 3px;
    margin-left: 10px;
  }
  .swatch.pending {
    background: #fde68a;
  }
  .swatch.confirmed {
    background: #bbf7d0;
  }
  .swatch.fp {
    background: #fecaca;
  }
</style>
