<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import type { FieldKey, Rule } from '../lib/types';
  import { FIELD_DEFS } from '../lib/fields';
  import { compileRule } from '../lib/engine';

  export let sections: { index: number; heading: string }[];
  export let editing: Rule | null = null;

  const dispatch = createEventDispatcher<{ save: { rule: Rule | null; draft: Omit<Rule, 'id' | 'createdAt' | 'updatedAt'> } }>();

  let name = '';
  let fieldKey: FieldKey = 'amount';
  let matchMode: 'keyword' | 'regex' = 'keyword';
  let patternText = '';
  let captureGroup = 0;
  let priority = 50;
  let rangeEnabled = false;
  let rangeStart = 0;
  let rangeEnd = 0;
  let contextEnabled = false;
  let contextPosition: 'before' | 'after' = 'before';
  let includeText = '';
  let excludeText = '';
  let windowChars = 60;

  $: if (editing) {
    name = editing.name;
    fieldKey = editing.fieldKey;
    matchMode = editing.matchMode;
    patternText = editing.patterns.join('\n');
    captureGroup = editing.captureGroup;
    rangeEnabled = editing.sectionRange !== null;
    rangeStart = editing.sectionRange?.start ?? 0;
    rangeEnd = editing.sectionRange?.end ?? 0;
    contextEnabled = editing.context !== null;
    contextPosition = editing.context?.position ?? 'before';
    includeText = editing.context?.include.join('、') ?? '';
    excludeText = editing.context?.exclude.join('、') ?? '';
    windowChars = editing.context?.windowChars ?? 60;
  }

  const splitWords = (text: string) =>
    text
      .split(/[、,，\n]/)
      .map((item) => item.trim())
      .filter(Boolean);

  $: draftRule = {
    name: name.trim() || '未命名规则',
    enabled: editing?.enabled ?? true,
    priority,
    fieldKey,
    matchMode,
    patterns: matchMode === 'keyword' ? splitWords(patternText) : patternText.split('\n').map((s) => s.trim()).filter(Boolean),
    captureGroup,
    sectionRange: rangeEnabled
      ? { start: Math.min(rangeStart, rangeEnd), end: Math.max(rangeStart, rangeEnd) }
      : null,
    context: contextEnabled
      ? {
          position: contextPosition,
          include: splitWords(includeText),
          exclude: splitWords(excludeText),
          windowChars
        }
      : null
  };

  $: preview = compileRule({
    ...draftRule,
    id: editing?.id ?? 'preview',
    createdAt: 0,
    updatedAt: 0
  });

  function save() {
    dispatch('save', { rule: editing, draft: draftRule });
  }
</script>

<div class="panel editor">
  <h3>{editing ? '编辑规则' : '新建规则'}</h3>
  <div class="form-row">
    <label>规则名称<input bind:value={name} placeholder="例如：合同总金额（人民币）" /></label>
    <label>目标字段
      <select bind:value={fieldKey}>
        {#each FIELD_DEFS as def}
          <option value={def.key}>{def.label}</option>
        {/each}
      </select>
    </label>
    <label>优先级（小者优先）<input type="number" bind:value={priority} min="1" max="999" /></label>
  </div>

  <div class="form-row">
    <label>匹配方式
      <select bind:value={matchMode}>
        <option value="keyword">关键词（任一命中）</option>
        <option value="regex">正则表达式</option>
      </select>
    </label>
    <label>捕获组（0 取整段）<input type="number" bind:value={captureGroup} min="0" max="20" /></label>
  </div>

  <label>{matchMode === 'keyword' ? '关键词（顿号/逗号/换行分隔）' : '正则（每行一条，支持捕获组）'}
    <textarea rows="3" bind:value={patternText} placeholder={matchMode === 'keyword' ? '终止、解除' : '(?:总金额)[^。]*?([0-9,，.]+)\\s*元'}></textarea>
  </label>

  {#if preview.compileErrors.length > 0}
    <div class="error-box">
      {#each preview.compileErrors as err}
        <div>正则错误：{err}</div>
      {/each}
    </div>
  {/if}

  <div class="toggle-row">
    <label class="inline"><input type="checkbox" bind:checked={rangeEnabled} /> 限定章节范围</label>
  </div>
  {#if rangeEnabled}
    <div class="form-row">
      <label>起始章节
        <select bind:value={rangeStart}>
          {#each sections as section}
            <option value={section.index}>{section.index}. {section.heading}</option>
          {/each}
        </select>
      </label>
      <label>结束章节
        <select bind:value={rangeEnd}>
          {#each sections as section}
            <option value={section.index}>{section.index}. {section.heading}</option>
          {/each}
        </select>
      </label>
    </div>
  {/if}

  <div class="toggle-row">
    <label class="inline"><input type="checkbox" bind:checked={contextEnabled} /> 启用前后文条件</label>
  </div>
  {#if contextEnabled}
    <div class="form-row">
      <label>上下文位置
        <select bind:value={contextPosition}>
          <option value="before">命中点之前</option>
          <option value="after">命中点之后</option>
        </select>
      </label>
      <label>窗口字符数<input type="number" bind:value={windowChars} min="10" max="2000" step="10" /></label>
    </div>
    <label>窗口内必须包含（全部满足，顿号分隔）<input bind:value={includeText} placeholder="终止" /></label>
    <label>窗口内出现任一即排除<input bind:value={excludeText} placeholder="续签、自动终止" /></label>
  {/if}

  <div class="actions">
    <button class="primary" on:click={save} disabled={preview.compileErrors.length > 0 || draftRule.patterns.length === 0}>
      {editing ? '保存修改' : '添加规则'}
    </button>
    {#if editing}
      <button on:click={() => dispatch('save', { rule: null, draft: draftRule })}>取消编辑</button>
    {/if}
  </div>
</div>

<style>
  .editor h3 {
    margin: 0 0 12px;
  }
  .form-row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: 10px;
    margin-bottom: 10px;
  }
  label {
    display: block;
    margin-bottom: 10px;
    color: var(--muted);
  }
  label.inline {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 0;
  }
  label.inline input {
    width: auto;
  }
  .toggle-row {
    margin: 6px 0 10px;
  }
  .actions {
    display: flex;
    gap: 8px;
    margin-top: 8px;
  }
  .error-box {
    background: var(--danger-soft);
    color: var(--danger);
    border-radius: 6px;
    padding: 8px 10px;
    margin-bottom: 10px;
    font-size: 12px;
  }
</style>
