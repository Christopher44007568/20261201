<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import Icon from './Icon.svelte';
  import { formatBytes, formatCount } from '../json-serialize';
  import type { LoadedSource, ReferenceInfo, TrimResult, TreeResult } from '../types';

  export let source: LoadedSource | null = null;
  export let result: TrimResult | null = null;
  export let tree: TreeResult | null = null;
  export let ruleCount = 0;
  export let loading = false;

  const dispatch = createEventDispatcher<{ download: void; copy: void }>();

  let copied = false;
  let copyTimer: ReturnType<typeof setTimeout> | null = null;

  $: originalBytes = source?.bytes.length ?? 0;
  $: outputBytes = result?.outputBytes ?? 0;
  $: deltaBytes = originalBytes - outputBytes;
  $: deltaPercent =
    originalBytes > 0 ? Math.round((Math.abs(deltaBytes) / originalBytes) * 1000) / 10 : 0;
  $: retainedPercent =
    originalBytes > 0 ? Math.min(100, (outputBytes / originalBytes) * 100) : 100;
  $: changedArrays = result?.arrays.changes ?? [];
  $: referenceInfo = result?.references;
  $: previewText = result?.outputPreview ?? '';
  $: refHighlights = tree?.references
    .filter((ref) => ref.status === 'cycle' || ref.status === 'dangling')
    .slice(0, 3) ?? [];

  function copyOutput(): void {
    if (!result) return;
    dispatch('copy');
    copied = true;
    if (copyTimer) clearTimeout(copyTimer);
    copyTimer = setTimeout(() => (copied = false), 1800);
  }

  function refStatusLabel(ref: ReferenceInfo): string {
    if (ref.status === 'cycle') return '循环';
    if (ref.status === 'dangling') return '失效';
    if (ref.status === 'shared') return '共享';
    return '有效';
  }
</script>

<aside class="preview-panel" aria-label="裁剪预览">
  <div class="panel-heading preview-heading">
    <span class="step-index">03</span>
    <div>
      <h2>裁剪预览</h2>
      <p>每次规则变更后实时重算</p>
    </div>
    <span class="live-badge"><i></i>LIVE</span>
  </div>

  {#if loading || !result || !source}
    <div class="preview-loading">
      <span class="spinner"></span>
      <strong>等待数据源</strong>
      <p>载入 JSON 后，这里会显示裁剪后的体积与引用变化。</p>
    </div>
  {:else}
    <div class="preview-scroll">
      <section class="size-section">
        <div class="size-topline">
          <span>输出体积</span>
          <span class:grow={deltaBytes < 0} class:shrink={deltaBytes > 0} class="delta-pill">
            {deltaBytes >= 0 ? '−' : '+'}{deltaPercent}%
          </span>
        </div>
        <div class="size-number">
          <strong>{formatBytes(outputBytes)}</strong>
          <span>原文件 {formatBytes(originalBytes)}</span>
        </div>
        <div class="size-track" aria-label={`保留原体积的 ${retainedPercent.toFixed(1)}%`}>
          <span style={`width:${Math.max(2, retainedPercent)}%`}></span>
          <i>保留 {retainedPercent.toFixed(1)}%</i>
        </div>
        <div class="size-facts">
          <span><b>{formatCount(result.droppedFields)}</b> 个字段被丢弃</span>
          <span><b>{formatCount(result.maskedFields)}</b> 个字段已脱敏</span>
        </div>
      </section>

      <section class="preview-section array-section">
        <div class="section-title-row">
          <div>
            <span class="eyebrow">ARRAY LENGTH</span>
            <h3>数组长度</h3>
          </div>
          <span class="metric-pair">
            <b>{formatCount(result.arrays.outputItems)}</b>
            <span>/ {formatCount(result.arrays.sourceItems)} 项</span>
          </span>
        </div>
        {#if changedArrays.length > 0}
          <div class="array-change-list">
            {#each changedArrays.slice(0, 5) as change}
              <div class="array-change">
                <code title={change.displayPath}>{change.displayPath}</code>
                <span class="array-flow">
                  <em>{formatCount(change.before)}</em>
                  <i>→</i>
                  <strong>{formatCount(change.after)}</strong>
                </span>
              </div>
            {/each}
          </div>
          {#if changedArrays.length > 5}
            <p class="more-note">另有 {changedArrays.length - 5} 个数组发生变化</p>
          {/if}
        {:else}
          <div class="quiet-state">
            <span class="quiet-icon"><Icon name="check" size={14} /></span>
            <span>所有数组长度保持不变</span>
          </div>
        {/if}
        <div class="array-foot">
          <span>{formatCount(result.arrays.sourceArrays)} 个源数组</span>
          <span>{result.arrays.removedArrays} 个数组被移除</span>
        </div>
      </section>

      <section class="preview-section reference-section">
        <div class="section-title-row">
          <div>
            <span class="eyebrow">REFERENCES</span>
            <h3>引用变化</h3>
          </div>
          <span class="metric-pair ref-pair">
            <b>{formatCount(referenceInfo?.output ?? 0)}</b>
            <span>/ {formatCount(referenceInfo?.source ?? 0)} $ref</span>
          </span>
        </div>
        <div class="ref-status-grid">
          <div class="ref-stat valid">
            <span>有效</span>
            <strong>{referenceInfo?.resolved ?? 0}</strong>
          </div>
          <div class="ref-stat warning">
            <span>失效</span>
            <strong>{referenceInfo?.dangling ?? 0}</strong>
          </div>
          <div class="ref-stat cycle">
            <span>循环</span>
            <strong>{referenceInfo?.cycles ?? 0}</strong>
          </div>
        </div>
        {#if (referenceInfo?.cycles ?? 0) > 0}
          <div class="ref-notice cycle">
            <Icon name="alert" size={14} />
            <p>检测到循环引用链。输出保留 <code>$ref</code> 指针，不做递归展开，因此不会卡死。</p>
          </div>
        {:else if (referenceInfo?.dangling ?? 0) > 0}
          <div class="ref-notice warning">
            <Icon name="alert" size={14} />
            <p>部分引用目标已被裁剪或脱敏，引用将标记为失效。</p>
          </div>
        {:else if (referenceInfo?.source ?? 0) === 0}
          <div class="quiet-state">
            <span class="quiet-icon"><Icon name="check" size={14} /></span>
            <span>未发现 $ref 或共享对象</span>
          </div>
        {:else}
          <div class="quiet-state">
            <span class="quiet-icon"><Icon name="check" size={14} /></span>
            <span>引用目标均可解析</span>
          </div>
        {/if}
        {#if refHighlights.length > 0}
          <div class="ref-highlights">
            {#each refHighlights as ref}
              <div class="ref-row">
                <span class:cycle={ref.status === 'cycle'} class:warning={ref.status === 'dangling'} class="ref-dot"></span>
                <code title={ref.displayPath}>{ref.displayPath}</code>
                <span class="ref-target">{ref.target}</span>
                <em>{refStatusLabel(ref)}</em>
              </div>
            {/each}
          </div>
        {/if}
      </section>

      <section class="output-section">
        <div class="output-heading">
          <div class="output-title">
            <span class="code-dot"></span>
            <strong>output.json</strong>
            <span>{formatBytes(outputBytes)}</span>
          </div>
          <div class="output-actions">
            <button type="button" on:click={copyOutput} title="复制输出 JSON">
              <Icon name={copied ? 'check' : 'copy'} size={14} />
              {copied ? '已复制' : '复制'}
            </button>
            <button type="button" on:click={() => dispatch('download')} title="下载输出 JSON">
              <Icon name="download" size={14} />
              下载
            </button>
          </div>
        </div>
        <div class="code-window">
          <pre><code>{previewText}</code></pre>
          {#if result.previewTruncated}
            <div class="preview-truncated">预览已截断，下载可获取完整输出。</div>
          {/if}
        </div>
      </section>

      {#if ruleCount === 0}
        <div class="no-rules-note">
          <Icon name="spark" size={14} />
          尚未设置规则。当前输出为原始记录的浅拷贝安全重建，字节数可能因空格格式不同而变化。
        </div>
      {/if}
    </div>
  {/if}
</aside>
