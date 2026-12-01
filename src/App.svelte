<script lang="ts">
  import { onMount, tick } from 'svelte';
  import Icon from './lib/components/Icon.svelte';
  import SourcePanel from './lib/components/SourcePanel.svelte';
  import PathTree from './lib/components/PathTree.svelte';
  import PreviewPanel from './lib/components/PreviewPanel.svelte';
  import {
    SAMPLE_SPECS,
    type SampleSpec
  } from './lib/samples';
  import { buildPathTree } from './lib/json-tree';
  import { applyTrimRules } from './lib/trim';
  import { sha256 } from './lib/hash';
  import {
    encodeText,
    inspectJson,
    parseJsonText,
    type ParsedJson
  } from './lib/source';
  import type {
    JsonValue,
    LoadedSource,
    Rules,
    RuleMode,
    TreeResult
  } from './lib/types';

  const COMMERCE_PRESET: Rules = {
    '/customers/*/email': 'mask',
    '/customers/*/phone': 'mask',
    '/customers/*/internalNote': 'drop',
    '/orders/*/shipping/phone': 'mask',
    '/orders/*/payment/cardLast4': 'mask',
    '/orders/*/operations/internalNote': 'drop',
    '/events/*/context/metadata/debug': 'drop'
  };

  const REFERENCE_PRESET: Rules = {
    '/records/*/email': 'mask',
    '/records/*/profile/privateNote': 'drop'
  };

  const sampleCache = new Map<SampleSpec['id'], string>();

  let source: LoadedSource | null = null;
  let parsedInfo: ParsedJson | null = null;
  let tree: TreeResult | null = null;
  let rules: Rules = {};
  let selected = new Set<string>();
  let expanded = new Set<string>(['']);
  let activeSample: SampleSpec['id'] | null = null;
  let loading = true;
  let loadError = '';
  let hashCheck:
    | { status: 'ok' | 'pending' | 'mismatch'; time: string; expected: string; actual: string }
    | null = null;
  let toastMessage = '';
  let toastTone: 'ok' | 'warn' = 'ok';
  let toastTimer: ReturnType<typeof setTimeout> | null = null;
  let pasteOpen = false;
  let pasteText = '';
  let pasteError = '';
  let helpOpen = false;

  $: trimResult = parsedInfo
    ? applyTrimRules(parsedInfo.value, rules, { maskValue: '••••••' })
    : null;
  $: ruleCount = Object.keys(rules).length;

  onMount(() => {
    void loadSample('commerce');
  });

  function defaultExpansion(sample: SampleSpec['id'] | null): Set<string> {
    if (!tree) return new Set(['']);
    const candidates =
      sample === 'references'
        ? ['', '/records', '/records/*', '/redirects', '/shared']
        : sample === 'commerce'
          ? ['', '/customers', '/customers/*', '/orders', '/orders/*']
          : [''];
    const known = new Set(tree.index.map((node) => node.pointer));
    return new Set(candidates.filter((pointer) => known.has(pointer)));
  }

  async function installSource(
    name: string,
    bytes: Uint8Array,
    text: string,
    sampleId: SampleSpec['id'] | null,
    preset: Rules
  ): Promise<{ ok: boolean; error?: string }> {
    loading = true;
    await tick();
    try {
      const value: JsonValue = parseJsonText(text);
      const info = inspectJson(value);
      const nextTree = buildPathTree(value);
      const hash = await sha256(bytes);
      source = {
        name,
        text,
        bytes,
        hash,
        format: info.rootType === 'array' ? 'JSON ARRAY' : 'JSON'
      };
      parsedInfo = info;
      tree = nextTree;
      rules = { ...preset };
      selected = new Set();
      activeSample = sampleId;
      expanded = defaultExpansion(sampleId);
      hashCheck = null;
      loadError = '';
      await tick();
      return { ok: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : '无法载入该数据源。';
      loadError = message;
      return { ok: false, error: message };
    } finally {
      loading = false;
    }
  }

  async function loadSample(id: SampleSpec['id']): Promise<void> {
    const spec = SAMPLE_SPECS.find((item) => item.id === id);
    if (!spec) return;
    const existing = sampleCache.get(id);
    const text = existing ?? spec.build();
    sampleCache.set(id, text);
    const preset =
      id === 'commerce' ? COMMERCE_PRESET : id === 'references' ? REFERENCE_PRESET : {};
    const outcome = await installSource(spec.fileName, encodeText(text), text, id, preset);
    if (!outcome.ok && outcome.error) showToast(outcome.error, 'warn');
  }

  async function loadFile(file: File): Promise<void> {
    loading = true;
    await tick();
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      const outcome = await installSource(
        file.name || 'untitled.json',
        bytes,
        text,
        null,
        {}
      );
      if (!outcome.ok && outcome.error) showToast(outcome.error, 'warn');
    } catch (error) {
      loading = false;
      loadError = error instanceof Error ? error.message : '读取文件失败。';
    }
  }

  async function submitPaste(): Promise<void> {
    pasteError = '';
    if (!pasteText.trim()) {
      pasteError = '请先粘贴 JSON 内容。';
      return;
    }
    const text = pasteText;
    const bytes = encodeText(text);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const outcome = await installSource(
      `pasted-${stamp}.json`,
      bytes,
      text,
      null,
      {}
    );
    if (outcome.ok) {
      pasteOpen = false;
      pasteText = '';
      showToast('已载入粘贴的 JSON 快照');
    } else {
      pasteError = outcome.error ?? '解析失败。';
    }
  }

  async function cancelTrim(): Promise<void> {
    if (!source || loading) return;
    hashCheck = {
      status: 'pending',
      time: '校验中',
      expected: source.hash,
      actual: source.hash
    };
    await tick();
    const actual = await sha256(source.bytes);
    const ok = actual === source.hash;
    rules = {};
    selected = new Set();
    hashCheck = {
      status: ok ? 'ok' : 'mismatch',
      time: new Intl.DateTimeFormat('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      }).format(new Date()),
      expected: source.hash,
      actual
    };
    showToast(
      ok ? '裁剪已取消，原文件 SHA-256 保持不变' : '哈希不一致，请重新载入文件',
      ok ? 'ok' : 'warn'
    );
  }

  function setRule(pointer: string, mode: RuleMode | null): void {
    const next = { ...rules };
    if (mode === null) delete next[pointer];
    else next[pointer] = mode;
    rules = next;
  }

  function applyBulkRule(event: CustomEvent<{ pointers: string[]; mode: RuleMode }>): void {
    const next = { ...rules };
    for (const pointer of event.detail.pointers) next[pointer] = event.detail.mode;
    rules = next;
  }

  function toggleSelection(event: CustomEvent<{ pointer: string; selected: boolean }>): void {
    const next = new Set(selected);
    if (event.detail.selected) next.add(event.detail.pointer);
    else next.delete(event.detail.pointer);
    selected = next;
  }

  function downloadOutput(): void {
    if (!trimResult || !source) return;
    const blob = new Blob([trimResult.outputText], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = source.name.replace(/\.json$/i, '') + '.trimmed.json';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('已生成裁剪后的 JSON 文件');
  }

  async function copyOutput(): Promise<void> {
    if (!trimResult) return;
    try {
      await navigator.clipboard.writeText(trimResult.outputText);
    } catch {
      showToast('浏览器未授予剪贴板权限', 'warn');
    }
  }

  function showToast(message: string, tone: 'ok' | 'warn' = 'ok'): void {
    toastMessage = message;
    toastTone = tone;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toastMessage = ''), 3200);
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      pasteOpen = false;
      helpOpen = false;
    }
  }
</script>

<svelte:window on:keydown={onKeydown} />

<div class="app-shell">
  <header class="app-header">
    <div class="brand">
      <span class="brand-mark"><Icon name="branch" size={24} strokeWidth={2} /></span>
      <div class="brand-copy">
        <div><h1>枝剪</h1><span>JSON PRUNER</span></div>
        <p>本地记录裁剪工作台</p>
      </div>
    </div>
    <div class="header-path">
      <span>工作台</span>
      <i>/</i>
      <strong>{source?.name ?? '未载入文件'}</strong>
    </div>
    <div class="header-actions">
      <span class="local-badge"><Icon name="shield" size={14} /> 本地处理 · 无网络请求</span>
      <button class="help-button" type="button" on:click={() => (helpOpen = true)}>
        <span>?</span> 处理说明
      </button>
    </div>
  </header>

  <main class="workspace">
    <SourcePanel
      {source}
      rootSummary={parsedInfo?.rootSummary ?? ''}
      {activeSample}
      samples={SAMPLE_SPECS}
      {loading}
      error={loadError}
      {ruleCount}
      {hashCheck}
      on:sample={(event) => loadSample(event.detail)}
      on:file={(event) => loadFile(event.detail)}
      on:paste={() => {
        pasteOpen = true;
        pasteError = '';
      }}
      on:cancel={cancelTrim}
    />

    {#if tree && source}
      {#key source.hash}
        <PathTree
          {tree}
          {rules}
          {selected}
          {expanded}
          {loading}
          on:expand={(event) => (expanded = event.detail)}
          on:select={toggleSelection}
          on:clearSelection={() => (selected = new Set())}
          on:rule={(event) => setRule(event.detail.pointer, event.detail.mode)}
          on:bulkRule={applyBulkRule}
        />
      {/key}
    {:else}
      <section class="tree-panel tree-placeholder">
        <div class="tree-loading">
          <span class="spinner"></span>
          <strong>{loading ? '正在构建安全路径索引…' : '等待 JSON 数据源'}</strong>
          <small>循环引用会折叠为 $ref，深度结构按需展开</small>
        </div>
      </section>
    {/if}

    <PreviewPanel
      {source}
      result={trimResult}
      {tree}
      {ruleCount}
      {loading}
      on:download={downloadOutput}
      on:copy={copyOutput}
    />
  </main>
</div>

{#if pasteOpen}
  <div class="modal-backdrop">
    <button
      class="backdrop-close"
      type="button"
      aria-label="关闭粘贴窗口"
      on:click={() => (pasteOpen = false)}
    ></button>
    <section
      class="modal paste-modal"
      role="dialog"
      aria-modal="true"
      aria-label="粘贴 JSON"
    >
      <div class="modal-heading">
        <div>
          <span class="eyebrow">LOCAL INPUT</span>
          <h2>粘贴 JSON 快照</h2>
          <p>内容仅保存在浏览器内存中，关闭标签页即丢弃。</p>
        </div>
        <button class="modal-close" type="button" on:click={() => (pasteOpen = false)}>
          <Icon name="close" size={18} />
        </button>
      </div>
      <textarea
        bind:value={pasteText}
        placeholder={'{\n  "records": [\n    { "id": 1, "email": "a@example.local" }\n  ]\n}'}
        spellcheck="false"
        aria-label="JSON 内容"
      ></textarea>
      {#if pasteError}
        <div class="modal-error"><Icon name="alert" size={14} /> {pasteError}</div>
      {/if}
      <div class="modal-actions">
        <span><Icon name="lock" size={13} /> 不会上传或写入磁盘</span>
        <button class="secondary-button" type="button" on:click={() => (pasteOpen = false)}>
          取消
        </button>
        <button class="primary-button" type="button" disabled={loading} on:click={submitPaste}>
          {loading ? '正在解析…' : '载入并解析'}
          <Icon name="chevronRight" size={15} />
        </button>
      </div>
    </section>
  </div>
{/if}

{#if helpOpen}
  <div class="modal-backdrop">
    <button
      class="backdrop-close"
      type="button"
      aria-label="关闭处理说明"
      on:click={() => (helpOpen = false)}
    ></button>
    <section
      class="modal help-modal"
      role="dialog"
      aria-modal="true"
      aria-label="处理说明"
    >
      <div class="modal-heading">
        <div>
          <span class="eyebrow">HOW IT WORKS</span>
          <h2>安全裁剪说明</h2>
          <p>所有计算均在浏览器主线程完成，不连接后端、模型或云存储。</p>
        </div>
        <button class="modal-close" type="button" on:click={() => (helpOpen = false)}>
          <Icon name="close" size={18} />
        </button>
      </div>
      <div class="help-grid">
        <article>
          <span class="help-icon"><Icon name="shield" size={18} /></span>
          <h3>原对象只读</h3>
          <p>裁剪引擎只遍历解析后的快照，并构造全新对象。取消后会用原始字节重新计算 SHA-256 进行核验。</p>
        </article>
        <article>
          <span class="help-icon"><Icon name="branch" size={18} /></span>
          <h3>父级覆盖与子级恢复</h3>
          <p>规则沿路径向下继承；父级“丢弃”时，子级显式“保留/脱敏”会保留必要容器骨架。</p>
        </article>
        <article>
          <span class="help-icon"><Icon name="layers" size={18} /></span>
          <h3>循环与超深结构</h3>
          <p>对象环不会递归展开，而会写成 <code>$ref</code> 指针；深路径采用惰性展开，搜索可直接定位。</p>
        </article>
        <article>
          <span class="help-icon"><Icon name="eye" size={18} /></span>
          <h3>预览口径</h3>
          <p>体积按 UTF-8 紧凑输出计算；数组项数按实际保留数量统计；引用状态按裁剪后的 JSON Pointer 解析。</p>
        </article>
      </div>
      <div class="modal-actions help-actions">
        <span>无外部请求 · 无账号 · 无持久化</span>
        <button class="primary-button" type="button" on:click={() => (helpOpen = false)}>
          了解了
        </button>
      </div>
    </section>
  </div>
{/if}

{#if toastMessage}
  <div class:toast-warn={toastTone === 'warn'} class="toast" role="status">
    <span><Icon name={toastTone === 'ok' ? 'check' : 'alert'} size={15} /></span>
    {toastMessage}
  </div>
{/if}
