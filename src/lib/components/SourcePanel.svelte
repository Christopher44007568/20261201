<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import Icon from './Icon.svelte';
  import { formatBytes } from '../json-serialize';
  import { shortHash } from '../hash';
  import type { SampleSpec } from '../samples';
  import type { LoadedSource } from '../types';

  export let source: LoadedSource | null = null;
  export let rootSummary = '';
  export let activeSample: SampleSpec['id'] | null = null;
  export let samples: SampleSpec[] = [];
  export let loading = false;
  export let error = '';
  export let ruleCount = 0;
  export let hashCheck:
    | { status: 'ok' | 'pending' | 'mismatch'; time: string; expected: string; actual: string }
    | null = null;

  const dispatch = createEventDispatcher<{
    sample: SampleSpec['id'];
    file: File;
    paste: void;
    cancel: void;
  }>();

  let fileInput: HTMLInputElement;
  let dragging = false;

  function chooseFile(): void {
    fileInput?.click();
  }

  function onFileChange(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (file) dispatch('file', file);
    input.value = '';
  }

  function onDrop(event: DragEvent): void {
    event.preventDefault();
    dragging = false;
    const file = event.dataTransfer?.files?.[0];
    if (file) dispatch('file', file);
  }
</script>

<aside class="source-panel">
  <div class="panel-heading">
    <span class="step-index">01</span>
    <div>
      <h2>数据源</h2>
      <p>文件只在当前标签页中读取</p>
    </div>
  </div>

  <input
    bind:this={fileInput}
    class="visually-hidden"
    type="file"
    accept=".json,.txt,application/json,text/plain"
    on:change={onFileChange}
  />

  <button
    class:dragging
    class="drop-zone"
    type="button"
    on:click={chooseFile}
    on:dragover|preventDefault={() => (dragging = true)}
    on:dragleave={() => (dragging = false)}
    on:drop={onDrop}
  >
    <span class="drop-icon"><Icon name="upload" size={21} /></span>
    <span class="drop-copy">
      <strong>{loading ? '正在读取与索引…' : '拖入 JSON 文件'}</strong>
      <small>或点击浏览本地文件 · 建议 ≤ 20 MB</small>
    </span>
  </button>
  {#if error}
    <div class="source-error">
      <Icon name="alert" size={14} />
      <span>{error}</span>
    </div>
  {/if}

  {#if source}
    <section class="file-card" aria-label="当前文件">
      <div class="file-card-top">
        <span class="file-icon"><Icon name="file" size={19} /></span>
        <div class="file-title">
          <strong title={source.name}>{source.name}</strong>
          <span>{rootSummary}</span>
        </div>
        <span class="format-badge">{source.format}</span>
      </div>
      <div class="file-facts">
        <span>{formatBytes(source.bytes.length)}</span>
        <i></i>
        <span>UTF-8</span>
        <i></i>
        <span>SHA-256</span>
      </div>
      <div class="hash-line" title={source.hash}>
        <Icon name="lock" size={13} />
        <code>{shortHash(source.hash)}</code>
        <span class="readonly-tag">只读</span>
      </div>
    </section>
  {/if}

  <div class="sample-section">
    <div class="section-label">
      <span>快速样例</span>
      <span class="section-hint">本地生成</span>
    </div>
    <div class="sample-list">
      {#each samples as sample}
        <button
          type="button"
          class:active={activeSample === sample.id}
          class="sample-button"
          on:click={() => dispatch('sample', sample.id)}
        >
          <span class="sample-dot"></span>
          <span class="sample-text">
            <strong>{sample.shortLabel}</strong>
            <small>{sample.description}</small>
          </span>
          {#if activeSample === sample.id}
            <span class="sample-check"><Icon name="check" size={13} /></span>
          {:else}
            <span class="sample-arrow"><Icon name="chevronRight" size={14} /></span>
          {/if}
        </button>
      {/each}
    </div>
    <button class="paste-button" type="button" on:click={() => dispatch('paste')}>
      <Icon name="code" size={15} />
      <span>直接粘贴 JSON</span>
      <kbd>⌘ V</kbd>
    </button>
  </div>

  <div class="integrity-note">
    <span class="integrity-icon"><Icon name="shield" size={18} /></span>
    <div>
      <strong>原始对象不可变</strong>
      <p>裁剪仅读取快照并构造新对象，所有规则操作都不会写回源数据。</p>
    </div>
  </div>

  {#if hashCheck}
    <div class:failed={hashCheck.status === 'mismatch'} class="hash-check">
      <span class="hash-check-icon">
        <Icon name={hashCheck.status === 'ok' ? 'check' : 'alert'} size={14} />
      </span>
      <div>
        <strong>
          {hashCheck.status === 'ok'
            ? '取消完成 · 原文件哈希一致'
            : hashCheck.status === 'mismatch'
              ? '哈希校验失败'
              : '正在复核哈希…'}
        </strong>
        <small>{hashCheck.time} · {shortHash(hashCheck.actual)}</small>
      </div>
    </div>
  {/if}

  <div class="source-footer">
    <button
      class="cancel-button"
      type="button"
      disabled={!source || loading || hashCheck?.status === 'pending'}
      on:click={() => dispatch('cancel')}
    >
      <Icon name="undo" size={16} />
      <span>取消裁剪并校验哈希</span>
      {#if ruleCount > 0}<span class="rule-count">{ruleCount}</span>{/if}
    </button>
    <p>清除全部路径规则，恢复完整数据视图。</p>
  </div>
</aside>
