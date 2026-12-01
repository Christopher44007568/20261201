<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import Icon from './Icon.svelte';
  import { flattenTree } from '../json-tree';
  import { formatCount } from '../json-serialize';
  import type { PathNode, Rules, RuleMode, TreeResult } from '../types';

  export let tree: TreeResult;
  export let rules: Rules = {};
  export let selected: Set<string> = new Set();
  export let expanded: Set<string> = new Set();
  export let loading = false;

  const dispatch = createEventDispatcher<{
    expand: Set<string>;
    select: { pointer: string; selected: boolean };
    clearSelection: void;
    rule: { pointer: string; mode: RuleMode | null };
    bulkRule: { pointers: string[]; mode: RuleMode };
  }>();

  let query = '';
  let rulesOnly = false;

  $: rows = flattenTree(tree.root, expanded, query, rulesOnly, rules);
  $: normalizedQuery = query.trim().toLowerCase();
  $: matchCount = normalizedQuery
    ? tree.index.filter((node) => node.searchText.includes(normalizedQuery)).length
    : 0;
  $: visibleDataRows = rows.filter((node) => node.depth > 0).length;
  $: selectedCount = selected.size;
  $: cycleCount = tree.references.filter((ref) => ref.status === 'cycle').length;
  $: danglingCount = tree.references.filter((ref) => ref.status === 'dangling').length;
  $: allVisibleSelected =
    rows.length > 1 && rows.every((node) => node.depth === 0 || selected.has(node.pointer));

  function toggleExpand(pointer: string): void {
    const next = new Set(expanded);
    if (next.has(pointer)) next.delete(pointer);
    else next.add(pointer);
    dispatch('expand', next);
  }

  function expandTwoLevels(): void {
    const next = new Set<string>(['']);
    for (const node of tree.index) {
      if (node.depth <= 2) next.add(node.pointer);
    }
    dispatch('expand', next);
  }

  function collapseAll(): void {
    dispatch('expand', new Set<string>());
  }

  function toggleSelect(node: PathNode): void {
    if (node.depth === 0) return;
    dispatch('select', { pointer: node.pointer, selected: !selected.has(node.pointer) });
  }

  function toggleSelectAll(): void {
    const pointerList = rows
      .filter((node) => node.depth > 0)
      .map((node) => node.pointer);
    if (allVisibleSelected) {
      for (const pointer of pointerList) {
        if (selected.has(pointer)) dispatch('select', { pointer, selected: false });
      }
    } else {
      for (const pointer of pointerList) {
        if (!selected.has(pointer)) dispatch('select', { pointer, selected: true });
      }
    }
  }

  function applyRowRule(node: PathNode, event: Event): void {
    const value = (event.currentTarget as HTMLSelectElement).value;
    dispatch('rule', {
      pointer: node.pointer,
      mode: value ? (value as RuleMode) : null
    });
  }

  function applyBulk(mode: RuleMode): void {
    dispatch('bulkRule', { pointers: [...selected], mode });
  }

  function typeGlyph(node: PathNode): string {
    if (node.kind === 'array') return '[ ]';
    if (node.kind === 'arrayItem') return '↳';
    if (node.kind === 'object' || node.kind === 'root') return '{ }';
    if (node.kind === 'reference') return '↗';
    if (node.kind === 'mixed') return '◇';
    return '·';
  }

  function kindClass(node: PathNode): string {
    return `kind-${node.kind}`;
  }

  function arrayMeta(node: PathNode): string {
    if (node.valueType !== 'array' && node.kind !== 'array') return '';
    const range =
      node.arrayMin === node.arrayMax
        ? `${formatCount(node.arrayMin)} 项`
        : `${formatCount(node.arrayMin)}–${formatCount(node.arrayMax)} 项`;
    return node.occurrences > 1
      ? `${formatCount(node.occurrences)} 个数组 · ${range}`
      : range;
  }

  function refLabel(node: PathNode): string {
    if (!node.reference) return '';
    if (node.reference.status === 'cycle') return '循环引用';
    if (node.reference.status === 'dangling') return '目标失效';
    if (node.reference.status === 'shared') return '共享对象';
    return '有效引用';
  }
</script>

<section class="tree-panel" aria-label="可搜索路径树">
  <div class="panel-heading tree-heading">
    <span class="step-index">02</span>
    <div>
      <h2>路径裁剪</h2>
      <p>按字段选择保留、脱敏或丢弃</p>
    </div>
    <div class="tree-total">
      <strong>{formatCount(tree.index.length)}</strong>
      <span>路径</span>
    </div>
  </div>

  <div class="tree-toolbar">
    <label class="search-box">
      <Icon name="search" size={17} />
      <input
        type="search"
        placeholder="搜索字段、路径或 $ref…"
        bind:value={query}
        aria-label="搜索路径"
        spellcheck="false"
      />
      {#if query}
        <button type="button" class="clear-search" on:click={() => (query = '')} aria-label="清空搜索">
          <Icon name="close" size={13} />
        </button>
      {:else}
        <kbd>/</kbd>
      {/if}
    </label>
    <button
      class:active={rulesOnly}
      class="filter-toggle"
      type="button"
      title="仅显示已设置规则的路径"
      on:click={() => (rulesOnly = !rulesOnly)}
    >
      <Icon name="filter" size={14} />
      已设置
    </button>
    <button class="toolbar-icon" type="button" title="展开两层" on:click={expandTwoLevels}>
      <Icon name="layers" size={15} />
    </button>
    <button class="toolbar-icon" type="button" title="全部折叠" on:click={collapseAll}>
      <Icon name="chevron" size={15} />
    </button>
  </div>

  {#if selectedCount > 0}
    <div class="bulk-bar">
      <span class="bulk-count"><strong>{selectedCount}</strong> 个路径已选</span>
      <span class="bulk-divider"></span>
      <button type="button" on:click={() => applyBulk('keep')}>保留</button>
      <button type="button" class="mask-action" on:click={() => applyBulk('mask')}>脱敏</button>
      <button type="button" class="drop-action" on:click={() => applyBulk('drop')}>丢弃</button>
      <button
        type="button"
        class="bulk-close"
        aria-label="清除选择"
        on:click={() => dispatch('clearSelection')}
      >
        <Icon name="close" size={14} />
      </button>
    </div>
  {/if}

  {#if tree.truncated}
    <div class="tree-warning">
      <Icon name="alert" size={14} />
      数据量超过安全索引上限，路径树仅展示已扫描部分；裁剪仍按规则流式执行。
    </div>
  {/if}
  {#if cycleCount > 0 || danglingCount > 0}
    <div class="tree-ref-banner">
      <span class="tree-ref-icon"><Icon name="alert" size={14} /></span>
      <span>
        引用扫描：<strong>{cycleCount}</strong> 条循环、
        <strong>{danglingCount}</strong> 条失效。循环节点作为
        <code>$ref</code> 叶节点展示，不会递归展开。
      </span>
    </div>
  {/if}

  <div class:loading class="tree-columns">
    <button
      class="select-all"
      type="button"
      class:active={allVisibleSelected}
      on:click={toggleSelectAll}
      title="选择当前可见路径"
      aria-label="选择当前可见路径"
    >
      <span class="checkbox-mark">{#if allVisibleSelected}<Icon name="check" size={11} />{/if}</span>
    </button>
    <span>字段 / 路径</span>
    <span>类型</span>
    <span>值预览</span>
    <span class="rule-column">规则</span>
  </div>

  <div class="tree-scroll" role="tree" aria-label="JSON 路径">
    {#if loading}
      <div class="tree-loading">
        <span class="spinner"></span>
        <strong>正在扫描对象图…</strong>
        <small>超深结构会采用惰性展开</small>
      </div>
    {:else if normalizedQuery && rows.length <= 1}
      <div class="tree-empty">
        <span class="empty-mark"><Icon name="search" size={23} /></span>
        <strong>未找到匹配路径</strong>
        <p>尝试搜索字段名、完整路径或 <code>$ref</code>。</p>
      </div>
    {:else if rulesOnly && Object.keys(rules).length === 0}
      <div class="tree-empty">
        <span class="empty-mark"><Icon name="filter" size={23} /></span>
        <strong>还没有路径规则</strong>
        <p>关闭筛选后，勾选字段并选择一种处理方式。</p>
      </div>
    {:else}
      {#each rows as node (node.pointer)}
        <div
          class:root-row={node.depth === 0}
          class:selected={selected.has(node.pointer)}
          class:has-rule={Boolean(rules[node.pointer])}
          class:rule-mask={rules[node.pointer] === 'mask'}
          class:rule-drop={rules[node.pointer] === 'drop'}
          class:rule-keep={rules[node.pointer] === 'keep'}
          class="tree-row"
          role="treeitem"
          aria-expanded={node.children.length > 0 ? expanded.has(node.pointer) : undefined}
          aria-selected={selected.has(node.pointer)}
        >
          <div class="row-main" style={`--depth:${Math.min(node.depth, 16)}`}>
            <span class="indent-guides" aria-hidden="true"></span>
            <button
              class:invisible={node.children.length === 0}
              class="expand-button"
              type="button"
              aria-label={expanded.has(node.pointer) ? '折叠' : '展开'}
              on:click={() => toggleExpand(node.pointer)}
            >
              <Icon name={expanded.has(node.pointer) ? 'chevronDown' : 'chevronRight'} size={13} />
            </button>
            <button
              class:active={selected.has(node.pointer)}
              class="row-checkbox"
              type="button"
              disabled={node.depth === 0}
              aria-label={`选择 ${node.displayPath}`}
              on:click={() => toggleSelect(node)}
            >
              <span>{#if selected.has(node.pointer)}<Icon name="check" size={10} />{/if}</span>
            </button>
            <span class={`type-glyph ${kindClass(node)}`}>{typeGlyph(node)}</span>
            <div class="node-label">
              <span class="node-name" title={node.displayPath}>{node.label}</span>
              <span class="node-path">{node.displayPath}</span>
            </div>
            <span class="node-type">
              {#if node.reference}
                <span class:warning={node.reference.status === 'dangling'} class:cycle={node.reference.status === 'cycle'} class="ref-badge">
                  {refLabel(node)}
                </span>
              {:else if arrayMeta(node)}
                <span>{arrayMeta(node)}</span>
              {:else if node.kind === 'object' || node.kind === 'root'}
                <span>{node.children.length} 字段</span>
              {:else}
                <span>{node.valueType}</span>
              {/if}
            </span>
            <span class="value-preview" title={node.valuePreview}>{node.valuePreview}</span>
            <select
              class:has-value={Boolean(rules[node.pointer])}
              class:mask-value={rules[node.pointer] === 'mask'}
              class:drop-value={rules[node.pointer] === 'drop'}
              class:keep-value={rules[node.pointer] === 'keep'}
              class="rule-select"
              value={rules[node.pointer] ?? ''}
              disabled={node.depth === 0}
              aria-label={`${node.displayPath} 的处理规则`}
              on:change={(event) => applyRowRule(node, event)}
            >
              <option value="">继承</option>
              <option value="keep">保留</option>
              <option value="mask">脱敏</option>
              <option value="drop">丢弃</option>
            </select>
          </div>
          {#if node.depth > 0 && rules[node.pointer]}
            <span class="rule-edge" aria-hidden="true"></span>
          {/if}
        </div>
      {/each}
    {/if}
  </div>

  <footer class="tree-footer">
    <div class="tree-legend">
      <span><i class="legend-dot keep"></i>保留</span>
      <span><i class="legend-dot mask"></i>脱敏</span>
      <span><i class="legend-dot drop"></i>丢弃</span>
      <span class="legend-parent">父级规则覆盖子树，子级显式规则可恢复</span>
    </div>
    <span class="visible-count">
      {#if normalizedQuery}
        {matchCount} 个匹配 · {visibleDataRows} 行可见
      {:else}
        {visibleDataRows} 行可见
      {/if}
    </span>
  </footer>
</section>
