<script lang="ts">
  import { getWorkspace } from './workspace.svelte';
  import { buildMeasurements, visibleRange, DEFAULT_ROW_HEIGHT } from './virtualList';
  import ParagraphEditor from './ParagraphEditor.svelte';
  import type { ReviewIssue, TextSelection } from '../core/types';

  const workspace = getWorkspace();
  const ws = $derived(workspace.state);

  let viewport: HTMLDivElement | undefined = $state();
  let scrollTop = $state(0);
  let viewportHeight = $state(600);
  let heights: number[] = $state([]);
  let restored = false;
  let scrollTimer: ReturnType<typeof setTimeout> | undefined;
  let programmaticScroll = false;

  const paragraphs = $derived(ws.paragraphs);
  const measurements = $derived(buildMeasurements(paragraphs.length, heights));
  const range = $derived(visibleRange(measurements.items, scrollTop, viewportHeight, 6));
  const visibleParagraphs = $derived(paragraphs.slice(range.start, range.end));

  const issuesByParagraph = $derived.by(() => {
    const map = new Map<string, ReviewIssue[]>();
    for (const issue of ws.issues) {
      const list = map.get(issue.paragraphId) ?? [];
      list.push(issue);
      map.set(issue.paragraphId, list);
    }
    return map;
  });

  const activeIssue = $derived(
    ws.activeIssueId ? ws.issues.find((issue) => issue.id === ws.activeIssueId) ?? null : null
  );

  function measureVisible() {
    const element = viewport;
    if (!element) return;
    const changed = [...element.querySelectorAll<HTMLElement>('[data-paragraph-id]')].flatMap((node) => {
      const index = paragraphs.findIndex((paragraph) => paragraph.id === node.dataset.paragraphId);
      if (index < 0) return [];
      const height = node.getBoundingClientRect().height;
      return Math.abs((heights[index] ?? 0) - height) > 1 ? [{ index, height }] : [];
    });
    if (changed.length > 0) {
      const next = [...heights];
      for (const item of changed) next[item.index] = item.height;
      heights = next;
    }
  }

  $effect(() => {
    range;
    queueMicrotask(measureVisible);
  });

  function onScroll() {
    const element = viewport;
    if (!element) return;
    scrollTop = element.scrollTop;
    if (programmaticScroll) return;
    if (scrollTimer) clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      const top = element.scrollTop;
      const hit = [...element.querySelectorAll<HTMLElement>('[data-paragraph-id]')].find((node) => {
        const rect = node.getBoundingClientRect();
        return rect.bottom > element.getBoundingClientRect().top;
      });
      workspace.store.recordScroll(top, hit?.dataset.paragraphId ?? null);
    }, 120);
  }

  function restoreScroll() {
    const element = viewport;
    if (!element || restored) return;
    restored = true;
    const anchor = ws.scrollAnchor;
    if (anchor.scrollTop > 0) {
      element.scrollTop = anchor.scrollTop;
      scrollTop = anchor.scrollTop;
      return;
    }
    if (anchor.paragraphId) {
      const index = paragraphs.findIndex((paragraph) => paragraph.id === anchor.paragraphId);
      if (index >= 0) {
        const target = measurements.items[index]?.offset ?? 0;
        element.scrollTop = target;
        scrollTop = target;
      }
    }
  }

  $effect(() => {
    if (viewport && ws.paragraphs.length > 0) restoreScroll();
  });

  // 跳转问题时滚动到目标段落
  $effect(() => {
    const targetId = ws.activeParagraphId;
    const element = viewport;
    if (!element || !targetId || !restored) return;
    const index = paragraphs.findIndex((paragraph) => paragraph.id === targetId);
    if (index < 0) return;
    programmaticScroll = true;
    const node = element.querySelector<HTMLElement>(`[data-paragraph-id="${targetId}"]`);
    if (node) {
      node.scrollIntoView({ block: 'center', behavior: 'auto' });
    } else {
      element.scrollTop = measurements.items[index]?.offset ?? 0;
    }
    scrollTop = element.scrollTop;
    const release = () => {
      programmaticScroll = false;
    };
    requestAnimationFrame(() => requestAnimationFrame(release));
  });

  const resizeObserver: ResizeObserver | null = $state(
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver((entries) => {
          for (const entry of entries) viewportHeight = entry.contentRect.height;
        })
      : null
  );

  $effect(() => {
    const element = viewport;
    if (element && resizeObserver) resizeObserver.observe(element);
    return () => resizeObserver?.disconnect();
  });

  function handleDraft(paragraphId: string, text: string) {
    workspace.store.updateDraft(paragraphId, text);
  }

  function handleSelect(paragraphId: string, selection: TextSelection | null) {
    workspace.store.setActiveParagraph(paragraphId, selection);
  }
</script>

<section class="document" aria-label="稿件正文">
  <div class="viewport" bind:this={viewport} onscroll={onScroll}>
    <div class="spacer" style:height={`${measurements.totalHeight}px`}>
      <div
        class="window"
        style:transform={`translateY(${range.start ? measurements.items[range.start].offset : 0}px)`}
      >
        {#each visibleParagraphs as paragraph (paragraph.id)}
          <ParagraphEditor
            {paragraph}
            issues={issuesByParagraph.get(paragraph.id) ?? []}
            draftText={ws.drafts[paragraph.id]?.text ?? null}
            active={ws.activeParagraphId === paragraph.id}
            {activeIssue}
            activeSelection={ws.activeSelection}
            onDraft={handleDraft}
            onSave={(id) => workspace.store.saveDraft(id)}
            onDiscard={(id) => workspace.store.discardDraft(id)}
            onSelect={handleSelect}
            onFocusParagraph={(id) => workspace.store.setActiveParagraph(id, ws.activeSelection)}
            onOpenIssue={(id) => workspace.store.jumpToIssue(id)}
          />
        {/each}
      </div>
    </div>
  </div>
  <footer class="meta">
    共 {paragraphs.length} 段 · 渲染 {visibleParagraphs.length} 段 · 预估行高
    {DEFAULT_ROW_HEIGHT}px · 滚动 {Math.round(scrollTop)}px
  </footer>
</section>

<style>
  .document {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1;
    background: var(--bg);
  }

  .viewport {
    flex: 1;
    overflow-y: auto;
    padding: 16px 20px;
  }

  .spacer {
    position: relative;
    width: 100%;
  }

  .window {
    position: absolute;
    left: 20px;
    right: 20px;
    top: 0;
  }

  .meta {
    padding: 6px 16px;
    border-top: 1px solid var(--line);
    color: var(--muted);
    font-size: 12px;
    background: var(--panel);
  }
</style>
