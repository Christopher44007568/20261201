<script lang="ts">
  import type { ThreeWayRow, VersionId, VersionInput } from '../types';
  import ChangeBadge from './ChangeBadge.svelte';
  import DiffText from './DiffText.svelte';

  export let rows: ThreeWayRow[];
  export let order: VersionId[];
  export let versions: VersionInput[];

  const labels = new Map(versions.map((version) => [version.id, version.label]));

  const prevVersion: Record<VersionId, VersionId | null> = {
    v1: null,
    v2: 'v1',
    v3: 'v2'
  };

  function adjacentChange(row: ThreeWayRow, version: VersionId) {
    if (version === 'v1') return null;
    return version === 'v2' ? row.change12 : row.change23;
  }
</script>

<div class="panel">
  <table class="diff-table">
    <thead>
      <tr>
        <th style="width:96px">变化</th>
        {#each order as versionId (versionId)}
          <th>{labels.get(versionId)}</th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each rows as row (row.id)}
        <tr>
          <td>
            <div style="display:flex;flex-direction:column;gap:4px">
              <ChangeBadge kind={row.change12} />
              <ChangeBadge kind={row.change23} />
            </div>
          </td>
          {#each order as versionId (versionId)}
            {@const cell = row[versionId]}
            {@const previous = prevVersion[versionId]}
            <td>
              <div class="cell-text">
                {#if cell}
                  <DiffText
                    oldParagraph={previous ? row[previous] : null}
                    newParagraph={cell}
                  />
                {:else}
                  <span class="cell-empty">
                    （{labels.get(versionId)}中无此段）
                  </span>
                {/if}
              </div>
              {#if cell}
                <div class="paragraph-count">原段落 #{cell.index + 1}</div>
              {/if}
              {#if adjacentChange(row, versionId) !== null}
                <div class="paragraph-count">
                  较上一版：
                  <ChangeBadge kind={adjacentChange(row, versionId) ?? 'same'} />
                </div>
              {/if}
            </td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
</div>
