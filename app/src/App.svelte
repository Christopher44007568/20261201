<script lang="ts">
  import { appStore, addRule, applyHitToField, clearManualField, deleteRule, editHitNote, editHitValue, replaceContract, resetAll, selectFieldRows, setHitStatus, updateRule } from './lib/store';
  import type { ContractDoc, FieldKey, ReviewStatus, Rule } from './lib/types';
  import Toolbar from './components/Toolbar.svelte';
  import RuleEditor from './components/RuleEditor.svelte';
  import RuleList from './components/RuleList.svelte';
  import HitReview from './components/HitReview.svelte';
  import FieldTable from './components/FieldTable.svelte';
  import ContractView from './components/ContractView.svelte';

  type TabKey = 'rules' | 'review' | 'fields' | 'contract';
  let activeTab: TabKey = 'rules';
  let editing: Rule | null = null;

  const tabs: { key: TabKey; label: string }[] = [
    { key: 'rules', label: '规则整理' },
    { key: 'review', label: '命中复核' },
    { key: 'fields', label: '字段表' },
    { key: 'contract', label: '合同原文' }
  ];

  function handleSave(event: CustomEvent<{ rule: Rule | null; draft: Omit<Rule, 'id' | 'createdAt' | 'updatedAt'> }>): void {
    const { rule, draft } = event.detail;
    if (rule) {
      updateRule(rule.id, draft);
    } else {
      addRule(draft);
    }
    editing = null;
  }

  function handleImport(event: CustomEvent<ContractDoc>): void {
    replaceContract(event.detail);
  }

  function handleClearField(event: CustomEvent<FieldKey>): void {
    clearManualField(event.detail);
  }

  function handleStatus(event: CustomEvent<{ id: string; status: ReviewStatus }>): void {
    setHitStatus(event.detail.id, event.detail.status);
  }

  function handleEdit(event: CustomEvent<{ id: string; value: string }>): void {
    editHitValue(event.detail.id, event.detail.value);
  }

  function handleNote(event: CustomEvent<{ id: string; note: string }>): void {
    editHitNote(event.detail.id, event.detail.note);
  }

  function handleApply(event: CustomEvent<string>): void {
    applyHitToField(event.detail);
  }
</script>

<div class="page">
  <Toolbar
    doc={$appStore.doc}
    rules={$appStore.rules}
    hits={$appStore.hits}
    on:import={handleImport}
    on:reset={resetAll}
  />

  {#if $appStore.compileErrors.length > 0}
    <div class="panel error-banner">
      {#each $appStore.compileErrors as item (item.ruleId)}
        <div><strong>{item.ruleName}</strong>：{item.errors.join('；')}</div>
      {/each}
    </div>
  {/if}

  <nav class="tabs">
    {#each tabs as tab (tab.key)}
      <button class:selected={activeTab === tab.key} on:click={() => (activeTab = tab.key)}>
        {tab.label}
        {#if tab.key === 'review'}<span class="count">{$appStore.hits.length}</span>{/if}
      </button>
    {/each}
  </nav>

  {#if activeTab === 'rules'}
    <div class="grid two-col">
      <RuleEditor sections={$appStore.doc.sections} {editing} on:save={handleSave} />
      <RuleList
        rules={$appStore.rules}
        affectedSections={$appStore.lastAffectedSections}
        on:edit={(event) => (editing = event.detail)}
        on:delete={(event) => deleteRule(event.detail)}
        on:toggle={(event) => {
          const rule = $appStore.rules.find((item) => item.id === event.detail);
          if (rule) updateRule(rule.id, { enabled: !rule.enabled });
        }}
      />
    </div>
  {:else if activeTab === 'review'}
    <HitReview
      hits={$appStore.hits}
      rules={$appStore.rules}
      sectionHeadings={$appStore.doc.sections.map((section) => section.heading)}
      on:status={handleStatus}
      on:edit={handleEdit}
      on:note={handleNote}
      on:apply={handleApply}
    />
  {:else if activeTab === 'fields'}
    <FieldTable
      rows={selectFieldRows($appStore)}
      on:clear={handleClearField}
    />
  {:else}
    <ContractView doc={$appStore.doc} hits={$appStore.hits} />
  {/if}

  <footer class="muted">
    数据仅保存在当前浏览器 localStorage 与本地导出文件中；关闭页面不会上传任何内容。
  </footer>
</div>

<style>
  .page {
    max-width: 1280px;
    margin: 0 auto;
    padding: 20px;
    display: grid;
    gap: 16px;
  }
  .tabs {
    display: flex;
    gap: 8px;
  }
  .tabs button {
    border-radius: 999px;
  }
  .tabs button.selected {
    background: var(--primary);
    border-color: var(--primary);
    color: #fff;
  }
  .count {
    background: rgba(0, 0, 0, 0.12);
    border-radius: 999px;
    padding: 0 7px;
    margin-left: 4px;
    font-size: 12px;
  }
  .two-col {
    grid-template-columns: minmax(340px, 5fr) minmax(420px, 7fr);
    align-items: start;
  }
  @media (max-width: 960px) {
    .two-col {
      grid-template-columns: 1fr;
    }
  }
  .error-banner {
    background: var(--danger-soft);
    color: var(--danger);
    font-size: 12px;
  }
  footer {
    font-size: 12px;
    text-align: center;
    padding: 8px 0 24px;
  }
</style>
