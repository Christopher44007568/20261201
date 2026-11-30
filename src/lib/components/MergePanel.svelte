<script lang="ts">
  import type {
    MergeUnit,
    ThreeWayRow,
    VersionId,
    VersionInput
  } from '../types';
  import ChangeBadge from './ChangeBadge.svelte';

  export let units: MergeUnit[];
  export let rowsById: Map<string, ThreeWayRow>;
  export let versions: VersionInput[];
  export let order: VersionId[];
  export let onText: (unitId: string, text: string) => void;
  export let onNote: (unitId: string, note: string) => void;
  export let onMove: (unitId: string, delta: -1 | 1) => void;
  export let onCombine: (ids: string[]) => void;
  export let onSplit: (unitId: string) => void;

  let selected: string[] = [];

  const labels = new Map(versions.map((version) => [version.id, version.label]));

  function toggle(id: string) {
    selected = selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id];
  }

  function combineSelected() {
    const ids = units.map((unit) => unit.id).filter((id) => selected.includes(id));
    onCombine(ids);
    selected = [];
  }

  function toggleAll(event: Event) {
    const checked = (event.currentTarget as HTMLInputElement).checked;
    selected = checked ? units.map((unit) => unit.id) : [];
  }

  function handleText(unitId: string, event: Event) {
    onText(unitId, (event.currentTarget as HTMLTextAreaElement).value);
  }

  function handleNote(unitId: string, event: Event) {
    onNote(unitId, (event.currentTarget as HTMLTextAreaElement).value);
  }

  $: selectedAreAdjacent = (() => {
    if (selected.length < 2) return false;
    const positions = selected
      .map((id) => units.findIndex((unit) => unit.id === id))
      .sort((a, b) => a - b);
    return positions.every((position, index) => index === 0 || position === positions[index - 1] + 1);
  })();

  function sourceChips(unit: MergeUnit) {
    return unit.rowIds
      .map((rowId) => rowsById.get(rowId))
      .filter((row): row is ThreeWayRow => row !== undefined)
      .flatMap((row) =>
        (['v1', 'v2', 'v3'] as VersionId[])
          .filter((version) => row[version] !== null)
          .map((version) => `${labels.get(version)}#${(row[version]?.index ?? 0) + 1}`)
      );
  }
</script>

<div class="combine-bar">
  <label>
    <input
      type="checkbox"
      checked={selected.length === units.length && units.length > 0}
      on:change={toggleAll}
    />
    全选
  </label>
  <span>已选 {selected.length} 项</span>
  <button disabled={!selectedAreAdjacent} on:click={combineSelected}>
    组合所选段落
  </button>
  {#if !selectedAreAdjacent && selected.length > 1}
    <span class="hint">仅支持组合相邻单元</span>
  {/if}
  <span class="hint">顺序优先：{order.map((id) => labels.get(id)).join(' → ')}</span>
</div>

{#each units as unit, index (unit.id)}
  <section class="merge-unit">
    <header>
      <label>
        <input type="checkbox" checked={selected.includes(unit.id)} on:change={() => toggle(unit.id)} />
      </label>
      <span class="seq">第 {index + 1} 段</span>
      {#if unit.rowIds.length > 1}
        <span class="badge added">已组合 {unit.rowIds.length} 段</span>
      {/if}
      <div class="source-chips">
        来源：{sourceChips(unit).join('、') || '无'}
      </div>
    </header>

    {#each unit.rowIds as rowId (rowId)}
      {@const row = rowsById.get(rowId)}
      {#if row}
        <div class="source-chips" style="margin-bottom:6px">
          <ChangeBadge kind={row.change12} />
          <ChangeBadge kind={row.change23} />
        </div>
      {/if}
    {/each}

    <textarea
      value={unit.text}
      placeholder="合并后保留的正文"
      on:input={(event) => handleText(unit.id, event)}
    ></textarea>
    <textarea
      class="note-input"
      value={unit.note}
      placeholder="合并注记：例如采用定稿措辞、保留初稿细节、移动原因等"
      on:input={(event) => handleNote(unit.id, event)}
    ></textarea>

    <div class="unit-actions">
      <button disabled={index === 0} on:click={() => onMove(unit.id, -1)}>上移</button>
      <button disabled={index === units.length - 1} on:click={() => onMove(unit.id, 1)}>
        下移
      </button>
      <button disabled={unit.rowIds.length <= 1} on:click={() => onSplit(unit.id)}>
        拆分组合
      </button>
    </div>
  </section>
{/each}
