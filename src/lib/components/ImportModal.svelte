<script lang="ts">
  import {
    ArrowRight,
    FileSpreadsheet,
    Files,
    Languages,
    LockKeyhole,
    Upload,
    X,
  } from '@lucide/svelte'

  let {
    codebookName,
    codebookVersion,
    onClose,
    onFiles,
    onLoadSamples,
  }: {
    codebookName: string
    codebookVersion: string
    onClose: () => void
    onFiles: (files: File[]) => void
    onLoadSamples: () => void
  } = $props()

  let dragging = $state(false)
  let inputElement: HTMLInputElement
  let error = $state('')

  function submit(files: FileList | null) {
    if (!files?.length) return
    const selected = [...files]
    const invalid = selected.find((file) => !file.name.toLowerCase().endsWith('.csv'))
    if (invalid) {
      error = `“${invalid.name}”不是 CSV 文件`
      return
    }
    error = ''
    onFiles(selected)
  }

  function onDrop(event: DragEvent) {
    event.preventDefault()
    dragging = false
    submit(event.dataTransfer?.files ?? null)
  }
</script>

<svelte:window onkeydown={(event) => event.key === 'Escape' && onClose()} />

<div
  class="modal-backdrop"
  role="presentation"
  onclick={(event) => event.currentTarget === event.target && onClose()}
>
  <!-- svelte-ignore a11y_no_noninteractive_element_to_interactive_role -->
  <section
    class="modal"
    role="dialog"
    aria-modal="true"
    aria-labelledby="import-title"
    tabindex="-1"
  >
    <div class="modal-head">
      <div class="modal-title-wrap">
        <div class="modal-icon"><Upload size={18} strokeWidth={1.9} /></div>
        <div>
          <h2 id="import-title">导入问卷 CSV</h2>
          <p>可一次选择多个文件，表头将按代码本别名自动匹配。</p>
        </div>
      </div>
      <button type="button" class="icon-btn" onclick={onClose} aria-label="关闭">
        <X size={17} />
      </button>
    </div>

    <div class="modal-body">
      <button
        type="button"
        class:dragging
        class="drop-zone"
        onclick={() => inputElement.click()}
        ondragover={(event) => {
          event.preventDefault()
          dragging = true
        }}
        ondragleave={() => (dragging = false)}
        ondrop={onDrop}
      >
        <span class="drop-icon"><Files size={23} strokeWidth={1.6} /></span>
        <span class="drop-title">拖入 CSV 文件，或点击浏览</span>
        <span class="drop-hint">支持 UTF-8、逗号 / 分号分隔、引号包裹字段</span>
        <span class="language-row">
          <span>中文表头</span>
          <i></i>
          <span>English headers</span>
          <i></i>
          <span>En-têtes français</span>
        </span>
      </button>
      <input
        bind:this={inputElement}
        class="file-input"
        type="file"
        accept=".csv,text/csv"
        multiple
        onchange={(event) => {
          submit(event.currentTarget.files)
          event.currentTarget.value = ''
        }}
      />
      {#if error}<p class="import-error" role="alert">{error}</p>{/if}

      <div class="codebook-row">
        <span class="codebook-icon"><FileSpreadsheet size={16} strokeWidth={1.8} /></span>
        <div>
          <div class="codebook-name">{codebookName}</div>
          <div class="codebook-meta">代码本 {codebookVersion} · 自动推断数值单位与跳题条件</div>
        </div>
        <span class="pill pill-green">已加载</span>
      </div>

      <div class="modal-note">
        <LockKeyhole size={15} strokeWidth={1.8} />
        <p>文件只由浏览器读取并保存在当前页面内存中，不会上传至任何服务器。</p>
      </div>
    </div>

    <div class="modal-foot">
      <button type="button" class="btn btn-ghost" onclick={onLoadSamples}>
        <Languages size={14} />
        载入三语示例
      </button>
      <div class="foot-spacer"></div>
      <button type="button" class="btn" onclick={onClose}>取消</button>
      <button type="button" class="btn btn-primary" onclick={() => inputElement.click()}>
        选择文件 <ArrowRight size={14} />
      </button>
    </div>
  </section>
</div>

<style>
  .modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: 60;
    display: grid;
    place-items: center;
    padding: 30px;
    background: rgba(13, 29, 21, 0.46);
    backdrop-filter: blur(6px);
    animation: backdrop-in 160ms ease both;
  }

  .modal {
    width: 590px;
    max-width: 100%;
    border: 1px solid rgba(255, 255, 255, 0.35);
    border-radius: 18px;
    background: var(--surface);
    box-shadow: var(--shadow-lg);
    overflow: hidden;
    animation: modal-in 190ms ease both;
  }

  .modal-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    padding: 19px 21px 16px;
    border-bottom: 1px solid var(--line);
  }

  .modal-title-wrap {
    display: flex;
    align-items: center;
    gap: 11px;
  }

  .modal-icon {
    width: 36px;
    height: 36px;
    display: grid;
    place-items: center;
    border-radius: 10px;
    color: var(--brand);
    background: var(--brand-soft);
  }

  .modal h2 {
    font-size: 16px;
    font-weight: 650;
    letter-spacing: -0.2px;
  }

  .modal-head p {
    margin-top: 3px;
    color: var(--muted);
    font-size: 10px;
  }

  .modal-body {
    padding: 19px 21px;
  }

  .drop-zone {
    width: 100%;
    min-height: 188px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 7px;
    border: 1.5px dashed var(--line-strong);
    border-radius: 13px;
    color: var(--ink);
    background:
      radial-gradient(circle at 50% 0%, rgba(221, 239, 228, 0.55), transparent 48%),
      #fbfcf9;
    cursor: pointer;
    transition: 150ms ease;
  }

  .drop-zone:hover,
  .drop-zone.dragging {
    border-color: var(--brand);
    background: var(--brand-soft);
  }

  .drop-icon {
    width: 48px;
    height: 48px;
    margin-bottom: 3px;
    display: grid;
    place-items: center;
    border-radius: 13px;
    color: var(--brand);
    background: #fff;
    border: 1px solid var(--brand-line);
    box-shadow: 0 5px 14px rgba(27, 107, 80, 0.08);
  }

  .drop-title {
    font-size: 12px;
    font-weight: 650;
  }

  .drop-hint {
    color: var(--muted);
    font-size: 9.5px;
  }

  .language-row {
    margin-top: 7px;
    display: flex;
    align-items: center;
    gap: 7px;
    color: var(--muted-2);
    font-size: 8.5px;
  }

  .language-row i {
    width: 3px;
    height: 3px;
    border-radius: 50%;
    background: #bdc5bd;
  }

  .file-input {
    display: none;
  }

  .import-error {
    margin-top: 8px;
    color: var(--red);
    font-size: 10px;
  }

  .codebook-row {
    margin-top: 14px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 11px 13px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: #fafbf8;
  }

  .codebook-icon {
    width: 31px;
    height: 31px;
    display: grid;
    place-items: center;
    border-radius: 8px;
    color: var(--brand);
    background: var(--brand-soft);
  }

  .codebook-row > div {
    flex: 1;
  }

  .codebook-name {
    font-size: 10.5px;
    font-weight: 600;
  }

  .codebook-meta {
    margin-top: 2px;
    color: var(--muted-2);
    font-size: 8.5px;
  }

  .modal-note {
    display: flex;
    align-items: flex-start;
    gap: 7px;
    margin-top: 12px;
    color: var(--muted);
    font-size: 9px;
    line-height: 1.5;
  }

  .modal-note :global(svg) {
    flex: 0 0 auto;
    color: var(--brand);
  }

  .modal-foot {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 13px 21px;
    border-top: 1px solid var(--line);
    background: #fbfcfa;
  }

  .foot-spacer {
    flex: 1;
  }

  @keyframes backdrop-in {
    from { opacity: 0; }
    to { opacity: 1; }
  }

  @keyframes modal-in {
    from { opacity: 0; transform: translateY(8px) scale(0.985); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
</style>
