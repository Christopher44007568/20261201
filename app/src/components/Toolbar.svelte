<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import type { ContractDoc, Hit, Rule } from '../lib/types';
  import { parseSections } from '../lib/sections';
  import { uid } from '../lib/storage';

  export let doc: ContractDoc;
  export let rules: Rule[];
  export let hits: Hit[];

  const dispatch = createEventDispatcher<{ import: ContractDoc; reset: void }>();
  let message = '';

  function flash(text: string): void {
    message = text;
    setTimeout(() => (message = ''), 2500);
  }

  function onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      dispatch('import', {
        id: uid('doc'),
        name: file.name.replace(/\.[^.]+$/, ''),
        text,
        sections: parseSections(text)
      });
      flash(`已导入 ${file.name}`);
    };
    reader.readAsText(file);
    input.value = '';
  }

  function download(name: string, content: string, mime: string): void {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function exportRules(): void {
    download('contract-rules.json', JSON.stringify(rules, null, 2), 'application/json');
  }

  function exportResult(): void {
    const payload = {
      contract: { id: doc.id, name: doc.name },
      exportedAt: new Date().toISOString(),
      hits: hits.map((hit) => ({
        fieldKey: hit.fieldKey,
        section: hit.sectionIndex,
        snippet: hit.snippet,
        value: hit.editedValue ?? hit.value,
        status: hit.status,
        winnerRuleId: hit.winnerRuleId,
        sources: hit.sources
      }))
    };
    download('contract-hits.json', JSON.stringify(payload, null, 2), 'application/json');
  }
</script>

<div class="toolbar panel">
  <div class="brand">
    <strong>合同字段规则整理台</strong>
    <span class="muted">纯浏览器本地运行 · 无后端 / 无模型 API</span>
  </div>
  <div class="buttons">
    <label class="file-btn">
      导入合同文本
      <input type="file" accept=".txt,.md,text/plain" on:change={onFile} />
    </label>
    <button on:click={exportRules}>导出规则</button>
    <button on:click={exportResult}>导出命中结果</button>
    <button class="danger" on:click={() => dispatch('reset')}>恢复示例数据</button>
  </div>
  {#if message}<div class="flash">{message}</div>{/if}
</div>

<style>
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .brand {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .buttons {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .file-btn {
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 5px 12px;
    cursor: pointer;
    background: var(--panel);
  }
  .file-btn:hover {
    border-color: var(--primary);
    color: var(--primary);
  }
  .file-btn input {
    display: none;
  }
  .flash {
    flex-basis: 100%;
    color: var(--ok);
    font-size: 12px;
  }
</style>
