<script lang="ts">
  import { onMount, tick } from 'svelte';
  import ChangePreview from './components/ChangePreview.svelte';
  import ChapterReorder from './components/ChapterReorder.svelte';
  import DocumentPreview from './components/DocumentPreview.svelte';
  import TocPanel from './components/TocPanel.svelte';
  import { HistoryStack } from './lib/history';
  import { createDocumentIndex } from './lib/indexer';
  import { createReorderPreview } from './lib/reorder';
  import { createStressDocument, SAMPLE_DOCUMENT } from './lib/sample';
  import type {
    Chapter,
    DocumentIndex,
    HistorySnapshot,
    ReorderPreview,
    ScrollSnapshot
  } from './lib/types';

  const initialIndex = createDocumentIndex({ text: SAMPLE_DOCUMENT });
  const undoHistory = new HistoryStack(40);

  let text = $state(initialIndex.text);
  let index = $state.raw<DocumentIndex>(initialIndex);
  let pendingIds = $state<string[]>([...initialIndex.chapterIds]);
  let preview = $state.raw<ReorderPreview | null>(null);
  let previewOpen = $state(false);
  let activeId = $state(initialIndex.headings[0]?.id ?? '');
  let notice = $state('示例文档已载入，所有操作只发生在当前浏览器。');
  let historyVersion = $state(0);
  let editorEl = $state<HTMLTextAreaElement>();
  let previewEl = $state<HTMLDivElement>();
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  let lastHistoryAt = 0;
  let scrollFrame = 0;

  const metrics = $derived(index.metrics);
  const dirty = $derived(
    pendingIds.join('\u0000') !== index.chapterIds.join('\u0000')
  );
  const canUndo = $derived(historyVersion >= 0 && undoHistory.canUndo);
  const canRedo = $derived(historyVersion >= 0 && undoHistory.canRedo);
  const orderedChapters = $derived(
    pendingIds
      .map((id) => index.chapters.find((chapter) => chapter.id === id))
      .filter((chapter): chapter is Chapter => Boolean(chapter))
  );
  const activeHeading = $derived(activeId ? index.byId[activeId] : undefined);

  function showNotice(message: string): void {
    notice = message;
    if (noticeTimer) {
      clearTimeout(noticeTimer);
    }
    noticeTimer = setTimeout(() => {
      notice = '';
    }, 4200);
  }

  function captureScroll(): ScrollSnapshot {
    const tocList = document.querySelector<HTMLElement>(
      '[data-scroll-region="toc"]'
    );
    return {
      editorTop: editorEl?.scrollTop ?? 0,
      previewTop: previewEl?.scrollTop ?? 0,
      tocTop: tocList?.scrollTop ?? 0,
      activeAnchorId: activeId || undefined
    };
  }

  function snapshot(label: string): HistorySnapshot {
    return {
      text,
      index,
      scroll: captureScroll(),
      label
    };
  }

  function bumpHistory(): void {
    historyVersion += 1;
  }

  async function restoreSnapshot(snapshotValue: HistorySnapshot): Promise<void> {
    lastHistoryAt = 0;
    text = snapshotValue.text;
    index = snapshotValue.index;
    pendingIds = [...snapshotValue.index.chapterIds];
    preview = null;
    previewOpen = false;
    activeId =
      snapshotValue.scroll.activeAnchorId &&
      snapshotValue.index.byId[snapshotValue.scroll.activeAnchorId]
        ? snapshotValue.scroll.activeAnchorId
        : snapshotValue.index.headings[0]?.id ?? '';

    await tick();
    requestAnimationFrame(() => {
      if (editorEl) editorEl.scrollTop = snapshotValue.scroll.editorTop;
      if (previewEl) previewEl.scrollTop = snapshotValue.scroll.previewTop;
      const tocList = document.querySelector<HTMLElement>(
        '[data-scroll-region="toc"]'
      );
      if (tocList) tocList.scrollTop = snapshotValue.scroll.tocTop;
    });
  }

  function handleEditorInput(event: Event): void {
    const nextText = (event.currentTarget as HTMLTextAreaElement).value;
    if (nextText === text) return;

    const now = Date.now();
    if (now - lastHistoryAt > 800) {
      undoHistory.record(snapshot('编辑正文'));
      bumpHistory();
    }
    lastHistoryAt = now;

    const nextIndex = createDocumentIndex({ text: nextText, previous: index });
    text = nextText;
    index = nextIndex;
    preview = null;
    previewOpen = false;

    const available = new Set(nextIndex.chapterIds);
    const canKeepDraft =
      pendingIds.length === nextIndex.chapterIds.length &&
      new Set(pendingIds).size === pendingIds.length &&
      pendingIds.every((id) => available.has(id));
    if (!canKeepDraft) {
      pendingIds = [...nextIndex.chapterIds];
    }
  }

  async function undo(): Promise<void> {
    const target = undoHistory.undo(snapshot('重做'));
    if (!target) return;
    bumpHistory();
    await restoreSnapshot(target);
    showNotice(`已撤销${target.label}，目录、引用与滚动位置已恢复。`);
  }

  async function redo(): Promise<void> {
    const target = undoHistory.redo(snapshot('撤销'));
    if (!target) return;
    bumpHistory();
    await restoreSnapshot(target);
    showNotice(`已重做${target.label}。`);
  }

  function handleGlobalKeydown(event: KeyboardEvent): void {
    const command = event.ctrlKey || event.metaKey;
    if (!command) return;
    const key = event.key.toLocaleLowerCase();

    if (key === 'z' && !event.shiftKey && undoHistory.canUndo) {
      event.preventDefault();
      void undo();
    } else if (
      (key === 'y' || (key === 'z' && event.shiftKey)) &&
      undoHistory.canRedo
    ) {
      event.preventDefault();
      void redo();
    }
  }

  function scrollToHeading(id: string, smooth = true): void {
    if (!previewEl) return;
    const target = Array.from(
      previewEl.querySelectorAll<HTMLElement>('[data-heading-id]')
    ).find((element) => element.dataset.headingId === id);
    if (!target) return;

    const top =
      target.getBoundingClientRect().top -
      previewEl.getBoundingClientRect().top +
      previewEl.scrollTop -
      18;
    previewEl.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' });
  }

  function navigateTo(id: string, smooth = true): void {
    if (!index.byId[id]) return;
    activeId = id;
    scrollToHeading(id, smooth);
    window.history.replaceState(null, '', `#${encodeURIComponent(id)}`);
  }

  function handlePreviewClick(event: MouseEvent): void {
    const target = (event.target as Element).closest<HTMLAnchorElement>(
      'a[data-target-anchor]'
    );
    if (!target) return;
    event.preventDefault();
    const id = target.dataset.targetAnchor;
    if (id) navigateTo(id);
  }

  function previewLinkAction(node: HTMLElement): { destroy: () => void } {
    const listener = (event: MouseEvent) => handlePreviewClick(event);
    node.addEventListener('click', listener);
    return {
      destroy: () => node.removeEventListener('click', listener)
    };
  }

  function updateActiveHeading(): void {
    if (!previewEl) return;
    const previewTop = previewEl.getBoundingClientRect().top + 92;
    const headings = Array.from(
      previewEl.querySelectorAll<HTMLElement>('[data-heading-id]')
    );
    let current = headings[0]?.dataset.headingId ?? '';

    for (const heading of headings) {
      if (heading.getBoundingClientRect().top <= previewTop) {
        current = heading.dataset.headingId ?? current;
      } else {
        break;
      }
    }

    if (current && current !== activeId) {
      activeId = current;
    }
  }

  function handlePreviewScroll(): void {
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      updateActiveHeading();
    });
  }

  function moveChapter(fromIndex: number, toIndex: number): void {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= pendingIds.length ||
      toIndex >= pendingIds.length
    ) {
      return;
    }

    const next = [...pendingIds];
    const [chapterId] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, chapterId);
    pendingIds = next;
    preview = null;
    previewOpen = false;
  }

  function resetOrder(): void {
    pendingIds = [...index.chapterIds];
    preview = null;
    previewOpen = false;
    showNotice('章节顺序已还原，正文没有发生变化。');
  }

  function openReorderPreview(): void {
    if (!dirty) return;
    try {
      preview = createReorderPreview(index, pendingIds);
      previewOpen = true;
    } catch (error) {
      showNotice(error instanceof Error ? error.message : '无法生成重排预览');
    }
  }

  async function commitReorder(): Promise<void> {
    if (!preview) return;
    const committedPreview = preview;
    const keptActive = activeId;
    const chapterCount = committedPreview.before.chapters.length;

    undoHistory.record(snapshot('章节重排提交'));
    bumpHistory();
    lastHistoryAt = 0;
    text = committedPreview.afterText;
    index = committedPreview.after;
    pendingIds = [...committedPreview.after.chapterIds];
    preview = null;
    previewOpen = false;
    activeId =
      keptActive && committedPreview.after.byId[keptActive]
        ? keptActive
        : committedPreview.after.headings[0]?.id ?? '';

    await tick();
    if (activeId) scrollToHeading(activeId, false);
    showNotice(`已一次性提交 ${chapterCount} 个章节的新顺序，可撤销恢复全部视图。`);
  }

  async function replaceDocument(nextText: string, label: string): Promise<void> {
    undoHistory.record(snapshot(label));
    bumpHistory();
    lastHistoryAt = 0;
    const nextIndex = createDocumentIndex({ text: nextText });
    text = nextText;
    index = nextIndex;
    pendingIds = [...nextIndex.chapterIds];
    preview = null;
    previewOpen = false;
    activeId = nextIndex.headings[0]?.id ?? '';
    await tick();
    if (editorEl) editorEl.scrollTop = 0;
    if (previewEl) previewEl.scrollTop = 0;
    showNotice(
      `已载入${label}：${nextIndex.metrics.characterCount.toLocaleString('zh-CN')} 字符，${nextIndex.metrics.headingCount} 个标题。`
    );
  }

  async function loadStressDocument(): Promise<void> {
    showNotice('正在本地生成 20 万字符验收文档…');
    await new Promise((resolve) => setTimeout(resolve, 30));
    const stressText = createStressDocument(200_000);
    await replaceDocument(stressText, '20 万字符压测文档');
  }

  async function exportMarkdown(): Promise<void> {
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'outline-anchor-document.md';
    anchor.click();
    URL.revokeObjectURL(url);
    showNotice('Markdown 文件已从浏览器本地导出。');
  }

  async function copyMarkdown(): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      showNotice('Markdown 原文已复制到剪贴板。');
    } catch {
      showNotice('浏览器未允许剪贴板访问，请使用导出按钮。');
    }
  }

  onMount(() => {
    const hash = decodeURIComponent(window.location.hash.slice(1));
    if (hash && index.byId[hash]) {
      activeId = hash;
      setTimeout(() => navigateTo(hash, false), 80);
    }

    return () => {
      if (noticeTimer) clearTimeout(noticeTimer);
      if (scrollFrame) cancelAnimationFrame(scrollFrame);
    };
  });
</script>

<svelte:window onkeydown={handleGlobalKeydown} />

<div class="app-shell">
  <header class="topbar">
    <div class="brand">
      <div class="brand-mark" aria-hidden="true">
        <span>#</span>
      </div>
      <div>
        <div class="brand-line">
          <h1>锚点工坊</h1>
          <span class="local-badge"><i></i>仅本地</span>
        </div>
        <p>Incremental outline &amp; anchor lab</p>
      </div>
    </div>

    <div class="topbar-actions">
      <div class="history-actions" aria-label="历史记录">
        <button
          class="icon-button"
          type="button"
          title="撤销 Ctrl+Z"
          aria-label="撤销"
          disabled={!canUndo}
          onclick={() => void undo()}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 7 4 12l5 5"></path><path d="M5 12h8a6 6 0 0 1 6 6"></path>
          </svg>
        </button>
        <button
          class="icon-button"
          type="button"
          title="重做 Ctrl+Shift+Z"
          aria-label="重做"
          disabled={!canRedo}
          onclick={() => void redo()}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m15 7 5 5-5 5"></path><path d="M19 12h-8a6 6 0 0 0-6 6"></path>
          </svg>
        </button>
      </div>
      <span class="toolbar-separator" aria-hidden="true"></span>
      <button
        class="button ghost"
        type="button"
        onclick={() => void replaceDocument(SAMPLE_DOCUMENT, '示例文档')}
      >示例</button>
      <button
        class="button ghost stress-button"
        type="button"
        onclick={() => void loadStressDocument()}
      >20 万字压测</button>
      <button class="button secondary compact" type="button" onclick={() => void copyMarkdown()}>
        复制
      </button>
      <button class="button primary compact" type="button" onclick={() => void exportMarkdown()}>
        导出 Markdown
      </button>
    </div>
  </header>

  <div class="status-ribbon">
    <div class="document-facts">
      <span class="live-dot" aria-hidden="true"></span>
      <strong>本地草稿</strong>
      <span>{metrics.characterCount.toLocaleString('zh-CN')} 字符</span>
      <span>{metrics.headingCount} 个标题</span>
      <span>{metrics.referenceCount} 条内部引用</span>
      {#if activeHeading}
        <span class="current-path" title={activeHeading.accessibleName}>
          当前：{activeHeading.number} {activeHeading.title}
        </span>
      {/if}
    </div>
    <div class="index-metrics" aria-label="最近一次索引统计">
      <span class="metric-label">最近索引</span>
      <span><b>{metrics.parsedSections}</b> 节解析</span>
      <span><b>{metrics.reusedSections}</b> 节哈希复用</span>
      <span><b>{metrics.elapsedMs.toFixed(1)}</b> ms</span>
    </div>
  </div>

  <main class="studio-grid">
    <section class="panel editor-panel" aria-labelledby="editor-title">
      <header class="panel-header">
        <div>
          <p class="eyebrow">Source</p>
          <h2 id="editor-title">Markdown 原文</h2>
        </div>
        <div class="panel-tools">
          <span class="syntax-pill">ATX + Setext</span>
          <span class="line-pill">{text.split('\n').length.toLocaleString('zh-CN')} 行</span>
        </div>
      </header>
      <div class="editor-wrap">
        <textarea
          bind:this={editorEl}
          class="editor"
          value={text}
          aria-label="Markdown 文档编辑器"
          spellcheck="false"
          oninput={handleEditorInput}
        ></textarea>
      </div>
      <footer class="panel-footer">
        <span><kbd>Ctrl</kbd> + <kbd>Z</kbd> 撤销并恢复滚动位置</span>
        <span class="incremental-note">只重新解析内容变化的标题块</span>
      </footer>
    </section>

    <section class="panel preview-panel" aria-labelledby="preview-title">
      <header class="panel-header preview-header">
        <div>
          <p class="eyebrow">Reading view</p>
          <h2 id="preview-title">排版预览</h2>
        </div>
        <div class="preview-status">
          {#if activeHeading}
            <span class="active-anchor">#{activeHeading.id}</span>
          {/if}
          <button
            class="icon-button"
            type="button"
            aria-label="回到文档顶部"
            title="回到顶部"
            onclick={() => previewEl?.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m6 14 6-6 6 6"></path><path d="M12 8v11"></path>
            </svg>
          </button>
        </div>
      </header>
      <div
        class="preview-scroll"
        bind:this={previewEl}
        onscroll={handlePreviewScroll}
        use:previewLinkAction
      >
        <DocumentPreview
          {index}
          {activeId}
          oncopied={showNotice}
        />
      </div>
    </section>

    <aside class="sidebar" aria-label="目录与章节结构">
      <TocPanel {index} {activeId} onnavigate={navigateTo} />
      <ChapterReorder
        chapters={orderedChapters}
        {dirty}
        onmove={moveChapter}
        onpreview={openReorderPreview}
        onreset={resetOrder}
      />
      <div class="local-assurance">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3 5 6v5c0 4.6 2.8 8.5 7 10 4.2-1.5 7-5.4 7-10V6l-7-3Z"></path>
          <path d="m9 12 2 2 4-5"></path>
        </svg>
        <p><strong>100% 浏览器本地</strong>无后端、模型 API、云存储或平台账号。</p>
      </div>
    </aside>
  </main>

  {#if dirty}
    <div class="reorder-banner" role="status">
      <span class="pulse-dot" aria-hidden="true"></span>
      <p>章节顺序存在未提交草稿，正文与元数据尚未改变。</p>
      <button class="button secondary compact" type="button" onclick={openReorderPreview}>
        检查全部变化
      </button>
    </div>
  {/if}
</div>

{#if notice}
  <div class="toast" role="status" aria-live="polite">
    <span class="toast-icon" aria-hidden="true">✓</span>
    <span>{notice}</span>
    <button type="button" aria-label="关闭通知" onclick={() => (notice = '')}>×</button>
  </div>
{/if}

<ChangePreview
  {preview}
  open={previewOpen}
  onclose={() => (previewOpen = false)}
  oncommit={() => void commitReorder()}
/>
