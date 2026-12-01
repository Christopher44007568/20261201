<script lang="ts">
  import { Download, HardDrive, Undo2, Upload } from '@lucide/svelte'
  import type { ViewName } from '../types'

  let {
    active,
    undoCount,
    onUndo,
    onImport,
    onExport,
  }: {
    active: ViewName
    undoCount: number
    onUndo: () => void
    onImport: () => void
    onExport: () => void
  } = $props()

  const labels: Record<ViewName, string> = {
    overview: '质控工作台',
    rules: '规则与代码本',
    review: '修复审核',
  }
</script>

<header class="topbar">
  <div class="crumbs">
    <span class="crumb-root">云南乡村家庭调查</span>
    <span class="crumb-sep">/</span>
    <span class="crumb-current">{labels[active]}</span>
  </div>
  <div class="top-actions">
    <div class="local-status">
      <HardDrive size={13} strokeWidth={1.9} />
      <span>本地工作区</span>
      <i></i>
      <span>已同步至本机</span>
    </div>
    <button
      type="button"
      class="btn btn-ghost"
      disabled={undoCount === 0}
      title={undoCount > 0 ? `撤销最近一次操作（可撤销 ${undoCount} 步）` : '没有可撤销的操作'}
      onclick={onUndo}
    >
      <Undo2 size={15} strokeWidth={2} />
      <span>撤销</span>
      {#if undoCount > 0}<span class="undo-count">{undoCount}</span>{/if}
    </button>
    <div class="action-divider"></div>
    <button type="button" class="btn" onclick={onExport}>
      <Download size={14} strokeWidth={2} />
      导出结果
    </button>
    <button type="button" class="btn btn-primary" onclick={onImport}>
      <Upload size={14} strokeWidth={2} />
      导入 CSV
    </button>
  </div>
</header>

<style>
  .topbar {
    height: 62px;
    flex: 0 0 62px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
    padding: 0 38px;
    border-bottom: 1px solid var(--line);
    background: rgba(250, 251, 248, 0.94);
    backdrop-filter: blur(14px);
    position: sticky;
    top: 0;
    z-index: 20;
  }

  .crumbs {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 11.5px;
    white-space: nowrap;
  }

  .crumb-root {
    color: var(--muted-2);
  }

  .crumb-sep {
    color: #c3c9c1;
  }

  .crumb-current {
    font-weight: 600;
    color: var(--ink);
  }

  .top-actions {
    display: flex;
    align-items: center;
    gap: 7px;
  }

  .local-status {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-right: 8px;
    color: var(--muted);
    font-size: 10.5px;
    white-space: nowrap;
  }

  .local-status i {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #4e9c70;
    box-shadow: 0 0 0 3px rgba(78, 156, 112, 0.1);
  }

  .action-divider {
    width: 1px;
    height: 22px;
    background: var(--line);
    margin: 0 3px;
  }

  .undo-count {
    display: grid;
    place-items: center;
    min-width: 17px;
    height: 17px;
    padding: 0 4px;
    border-radius: 999px;
    color: var(--brand);
    background: var(--brand-soft);
    font-size: 9px;
  }

  @media (max-width: 1250px) {
    .topbar {
      padding-inline: 26px;
    }

    .local-status span:last-child {
      display: none;
    }
  }
</style>
