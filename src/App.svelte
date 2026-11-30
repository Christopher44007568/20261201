<script lang="ts">
  import { advisorStore, conflictCount } from './lib/stores/advisorStore';
  import GroupPanel from './lib/components/GroupPanel.svelte';
  import RecordTable from './lib/components/RecordTable.svelte';
  import AdoptionBar from './lib/components/AdoptionBar.svelte';
  import type { Candidate, GroupRule } from './lib/engine/types';

  let activeGroup = '';
  let selections = new Map<string, Candidate>();

  $: groups = Object.keys($advisorStore.rules).sort();
  $: if (groups.length > 0 && !groups.includes(activeGroup)) {
    activeGroup = groups[0];
  }
  $: visibleRecords = $advisorStore.records.filter((record) => record.group === activeGroup);
  $: pendingCount = selections.size;
  $: totalConflicts = $conflictCount;

  function onRuleChange(event: CustomEvent<{ group: string; rule: GroupRule }>) {
    advisorStore.updateGroupRule(event.detail.group, event.detail.rule);
    for (const recordId of selections.keys()) {
      const assessment = $advisorStore.assessments[recordId];
      const selected = selections.get(recordId);
      if (
        !assessment ||
        !assessment.candidates.some(
          (candidate) =>
            candidate.action === selected?.action &&
            candidate.suggestedValue === selected?.suggestedValue
        )
      ) {
        selections.delete(recordId);
      }
    }
    selections = new Map(selections);
  }

  function onSelect(event: CustomEvent<{ recordId: string; candidate: Candidate }>) {
    selections.set(event.detail.recordId, event.detail.candidate);
    selections = new Map(selections);
  }

  function adopt() {
    advisorStore.adoptSelected(selections);
    selections = new Map();
  }

  function rollback(batchId: string) {
    advisorStore.rollbackBatch(batchId);
    selections = new Map();
  }

  function onImport(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        advisorStore.importCsv(String(reader.result));
        selections = new Map();
      } catch (error) {
        window.alert(`CSV 导入失败：${(error as Error).message}`);
      }
    };
    reader.readAsText(file);
  }

  function reset() {
    advisorStore.resetSample();
    selections = new Map();
  }
</script>

<div class="app-shell">
  <header class="app-header">
    <div>
      <h1>规则驱动的异常值区间修复建议器</h1>
      <p>
        纯浏览器本地运行 · 证据来源：上下限 / 分位数 / 相邻序列 / 分组上下文 / 记录状态
      </p>
    </div>
    <div class="header-stats">
      <span class="tag info">记录 {$advisorStore.records.length} 条</span>
      <span class="tag warning">冲突 {totalConflicts} 条</span>
      <span class="tag ok">已采纳 {$advisorStore.adoptedIds.length} 条</span>
    </div>
  </header>

  <div class="notice">
    {$advisorStore.notice}
    {#if $advisorStore.lastChangedGroup}
      （重算范围：{$advisorStore.lastAffectedIds.length} 条，仅限
      {$advisorStore.lastChangedGroup}）
    {/if}
  </div>

  <AdoptionBar
    pendingCount={pendingCount}
    adoptions={$advisorStore.adoptions}
    auditReport={$advisorStore.auditReport}
    on:adopt={adopt}
    on:rollback={(event) => rollback(event.detail)}
    on:audit={() => advisorStore.runAudit()}
    on:import={(event) => onImport(event.detail)}
    on:reset={reset}
  />

  <div class="group-tabs">
    {#each groups as group (group)}
      <button
        class="ghost tab"
        class:active={group === activeGroup}
        on:click={() => (activeGroup = group)}
      >
        {group}
      </button>
    {/each}
  </div>

  {#if activeGroup}
    <GroupPanel
      group={activeGroup}
      rule={$advisorStore.rules[activeGroup]}
      stats={$advisorStore.stats[activeGroup]}
      on:change={onRuleChange}
    />

    <div class="panel">
      <div class="panel-title">
        记录与多源证据
        <span class="muted">（空值显示为斜体，真实零显示为绿色，冲突候选并列）</span>
      </div>
      <RecordTable
        records={visibleRecords}
        assessments={$advisorStore.assessments}
        adoptedIds={$advisorStore.adoptedIds}
        affectedIds={$advisorStore.lastAffectedIds}
        {selections}
        on:select={onSelect}
      />
    </div>
  {/if}
</div>

<style>
  .header-stats {
    display: flex;
    gap: 8px;
  }

  .group-tabs {
    display: flex;
    gap: 8px;
    margin-bottom: 12px;
    flex-wrap: wrap;
  }

  .tab.active {
    border-color: var(--primary);
    background: var(--primary-soft);
    color: var(--primary);
    font-weight: 600;
  }
</style>
