<script lang="ts">
  import { mergerStore } from './lib/store';
  import type { VersionId } from './lib/types';
  import VersionCard from './lib/components/VersionCard.svelte';
  import DiffView from './lib/components/DiffView.svelte';
  import MergePanel from './lib/components/MergePanel.svelte';
  import ExportPanel from './lib/components/ExportPanel.svelte';

  const orderPresets: { label: string; value: VersionId[] }[] = [
    { label: '初稿 → 修订 → 定稿', value: ['v1', 'v2', 'v3'] },
    { label: '定稿 → 修订 → 初稿', value: ['v3', 'v2', 'v1'] },
    { label: '修订 → 初稿 → 定稿', value: ['v2', 'v1', 'v3'] }
  ];

  let activeSection: 'diff' | 'merge' | 'export' = 'diff';

  function orderValue(order: VersionId[]): string {
    return order.join('|');
  }

  function applyOrder(event: Event) {
    const value = (event.currentTarget as HTMLSelectElement).value;
    mergerStore.setOrder(value.split('|') as VersionId[]);
  }
</script>

<main class="app-shell">
  <header class="app-header">
    <div>
      <h1>多版序言合并器</h1>
      <div class="subtitle">
        纯浏览器本地运行 · 数据仅保存在本机 localStorage，不连接后端、模型 API 或云存储
      </div>
    </div>
    <div class="toolbar">
      <button on:click={() => mergerStore.loadSample()}>载入示例</button>
      <button on:click={() => mergerStore.clearAll()}>清空文本</button>
    </div>
  </header>

  <h2 class="section-title">
    1. 三个版本输入
    <span class="hint">每段一行或空行分隔；修改文本后会自动重新对齐并重建合并单元</span>
  </h2>
  <div class="versions-grid">
    {#each $mergerStore.versions as version (version.id)}
      <VersionCard
        version={version}
        paragraphCount={$mergerStore.alignment.counts[version.id]}
        onLabel={(label) => mergerStore.updateVersionLabel(version.id, label)}
        onText={(text) => mergerStore.updateVersionText(version.id, text)}
      />
    {/each}
  </div>

  <h2 class="section-title">
    2. 版本顺序与段落差异
    <span class="hint">顺序同时决定默认保留哪一版的措辞</span>
  </h2>
  <div class="toolbar" style="margin-bottom:10px">
    <label for="order-select">保留顺序：</label>
    <select id="order-select" value={orderValue($mergerStore.order)} on:change={applyOrder}>
      {#each orderPresets as preset (preset.label)}
        <option value={orderValue(preset.value)}>{preset.label}</option>
      {/each}
    </select>
    <div class="legend">
      <span class="badge same">未变</span>
      <span class="badge modified">修改</span>
      <span class="badge moved">移动</span>
      <span class="badge moved-modified">移动并修改</span>
      <span class="badge added">新增</span>
      <span class="badge deleted">删除</span>
    </div>
  </div>

  <div class="toolbar" style="margin-bottom:12px">
    <button class={activeSection === 'diff' ? 'primary' : ''} on:click={() => (activeSection = 'diff')}>
      差异对照
    </button>
    <button class={activeSection === 'merge' ? 'primary' : ''} on:click={() => (activeSection = 'merge')}>
      合并编辑
    </button>
    <button class={activeSection === 'export' ? 'primary' : ''} on:click={() => (activeSection = 'export')}>
      导出
    </button>
  </div>

  {#if activeSection === 'diff'}
    <DiffView
      rows={$mergerStore.alignment.rows}
      order={$mergerStore.order}
      versions={$mergerStore.versions}
    />
  {:else if activeSection === 'merge'}
    <h2 class="section-title">
      3. 组合段落、调整顺序并填写注记
      <span class="hint">所有编辑自动保存到本机浏览器</span>
    </h2>
    <MergePanel
      units={$mergerStore.units}
      rowsById={$mergerStore.alignment.rowsById}
      versions={$mergerStore.versions}
      order={$mergerStore.order}
      onText={(unitId, text) => mergerStore.setUnitText(unitId, text)}
      onNote={(unitId, note) => mergerStore.setUnitNote(unitId, note)}
      onMove={(unitId, delta) => mergerStore.move(unitId, delta)}
      onCombine={(ids) => mergerStore.combine(ids)}
      onSplit={(unitId) => mergerStore.split(unitId)}
    />
  {:else}
    <h2 class="section-title">
      4. 导出合并稿与注记清单
      <span class="hint">两份文件使用相同的段落序号，逐段对应</span>
    </h2>
    <ExportPanel
      rows={$mergerStore.alignment.rows}
      units={$mergerStore.units}
      versions={$mergerStore.versions}
      order={$mergerStore.order}
    />
  {/if}
</main>
