<script lang="ts">
  import type { MergeUnit, ThreeWayRow, VersionId, VersionInput } from '../types';
  import { buildExport, downloadText } from '../exporter';

  export let rows: ThreeWayRow[];
  export let units: MergeUnit[];
  export let versions: VersionInput[];
  export let order: VersionId[];

  let copied = '';

  $: bundle = buildExport(rows, units, versions, order);

  async function copy(content: string, key: string) {
    try {
      await navigator.clipboard.writeText(content);
      copied = key;
      setTimeout(() => (copied = ''), 1500);
    } catch {
      copied = '剪贴板不可用';
    }
  }
</script>

<div class="export-grid">
  <div class="export-card">
    <h3>合并稿（Markdown）</h3>
    <p>逐段编号，注记随段附在正文之后。</p>
    <button class="primary" on:click={() => downloadText('preface-merged.md', bundle.markdown, 'text/markdown')}>
      下载 .md
    </button>
    <button on:click={() => copy(bundle.markdown, 'md')}>
      {copied === 'md' ? '已复制' : '复制'}
    </button>
  </div>
  <div class="export-card">
    <h3>注记清单（Markdown）</h3>
    <p>与合并稿相同序号，逐段列出来源与变化。</p>
    <button class="primary" on:click={() => downloadText('preface-notes.md', bundle.notesMarkdown, 'text/markdown')}>
      下载 .md
    </button>
    <button on:click={() => copy(bundle.notesMarkdown, 'notes')}>
      {copied === 'notes' ? '已复制' : '复制'}
    </button>
  </div>
  <div class="export-card">
    <h3>独立 HTML</h3>
    <p>单文件静态页面，可直接双击打开或打印。</p>
    <button class="primary" on:click={() => downloadText('preface-merged.html', bundle.html, 'text/html')}>
      下载 .html
    </button>
  </div>
  <div class="export-card">
    <h3>结构化 JSON</h3>
    <p>含每段来源行、变化类型与注记，便于校验对应关系。</p>
    <button class="primary" on:click={() => downloadText('preface-merged.json', bundle.json, 'application/json')}>
      下载 .json
    </button>
    <button on:click={() => copy(bundle.json, 'json')}>
      {copied === 'json' ? '已复制' : '复制'}
    </button>
  </div>
</div>
{#if copied === '剪贴板不可用'}
  <p class="hint" style="margin-top:8px">剪贴板不可用，请改用下载。</p>
{/if}
