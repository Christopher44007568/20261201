<script lang="ts">
  import { onMount, tick } from "svelte";
  import Icon from "../lib/Icon.svelte";
  import {
    getVisibleRowRange,
    splitInlineDiff,
    type DisplayRow,
  } from "../lib/diff";
  import type { Side } from "../lib/types";

  interface Props {
    side: Side;
    label: string;
    date: string;
    rows: DisplayRow[];
    totalHeight: number;
    changedCount: number;
    initialScroll: number;
    activeRowId: string | null;
    externalScroll: { top: number; nonce: number } | null;
    onscroll: (side: Side, top: number) => void;
    onupdate: (pairId: string, side: Side, text: string) => void;
    onactive: (pairId: string, pairIndex: number) => void;
    onfold: (foldId: string) => void;
  }

  let {
    side,
    label,
    date,
    rows,
    totalHeight,
    changedCount,
    initialScroll,
    activeRowId,
    externalScroll,
    onscroll,
    onupdate,
    onactive,
    onfold,
  }: Props = $props();

  let viewport: HTMLDivElement | undefined = $state();
  let viewportHeight = $state(600);
  let scrollTop = $state(0);
  let editingId: string | null = $state(null);
  let editingSnapshot = "";
  let programmaticTarget = 0;
  let lastExternalNonce = 0;

  const visible = $derived(
    getVisibleRowRange(rows, scrollTop, viewportHeight, 4),
  );
  const visibleRows = $derived(rows.slice(visible.start, visible.end));

  $effect(() => {
    const request = externalScroll;
    if (!request || request.nonce === lastExternalNonce) return;
    lastExternalNonce = request.nonce;
    programmaticTarget = request.top;
    if (viewport && Math.abs(viewport.scrollTop - request.top) > 0.5) {
      viewport.scrollTop = request.top;
      scrollTop = request.top;
    }
  });

  onMount(() => {
    if (!viewport) return;
    viewport.scrollTop = initialScroll;
    scrollTop = initialScroll;
    programmaticTarget = initialScroll;
  });

  function handleScroll() {
    if (!viewport) return;
    const nextTop = viewport.scrollTop;
    scrollTop = nextTop;
    if (Math.abs(nextTop - programmaticTarget) < 1) return;
    onscroll(side, nextTop);
  }

  function observeSize(node: HTMLDivElement) {
    const observer = new ResizeObserver(([entry]) => {
      viewportHeight = entry.contentRect.height;
    });
    observer.observe(node);
    return { destroy: () => observer.disconnect() };
  }

  function autofocus(node: HTMLTextAreaElement) {
    tick().then(() => {
      node.focus({ preventScroll: true });
      node.setSelectionRange(node.value.length, node.value.length);
    });
  }

  function startEditing(pairId: string, text: string) {
    editingSnapshot = text;
    editingId = pairId;
  }

  function stopEditing() {
    editingId = null;
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      const pair = rows.find(
        (row) => row.kind === "pair" && row.pair.id === editingId,
      );
      if (pair?.kind === "pair") onupdate(pair.pair.id, side, editingSnapshot);
      stopEditing();
    }
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      stopEditing();
    }
  }
</script>

<section class="editor-pane" data-side={side}>
  <header class="pane-header">
    <div class="version-meta">
      <span class="version-dot"></span>
      <div>
        <div class="version-line">
          <strong>{label}</strong>
          <span class="editable-badge">{side === "right" ? "可编辑" : "原版"}</span>
        </div>
        <span class="version-date">{date}</span>
      </div>
    </div>
    <div class="pane-stat">
      <strong>{changedCount}</strong>
      <span>处差异</span>
    </div>
  </header>

  <div
    class="pane-viewport"
    bind:this={viewport}
    onscroll={handleScroll}
    use:observeSize
    role="list"
    aria-label={`${label}文档内容`}
  >
    <div class="virtual-canvas" style={`height:${totalHeight}px`}>
      {#each visibleRows as row (row.key)}
        {#if row.kind === "fold"}
          <div
            class="fold-row"
            style={`top:${row.top}px;height:${row.height}px`}
            role="listitem"
          >
            <button
              type="button"
              class="fold-button"
              onclick={() => onfold(row.key)}
              aria-label={`展开 ${row.count} 个相同段落`}
            >
              <span class="fold-cap"></span>
              <Icon name="layers" size={14} strokeWidth={1.7} />
              <span>已折叠 <b>{row.count}</b> 个无差异段落</span>
              <span class="fold-action">点击展开</span>
              <Icon name="chevron-down" size={14} />
            </button>
          </div>
        {:else}
          {@const pair = row.pair}
          {@const parts = splitInlineDiff(pair.left, pair.right)}
          {@const sideParts = side === "left" ? parts.leftParts : parts.rightParts}
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_tabindex -->
          <div
            class="document-row"
            class:is-changed={row.status === "changed"}
            class:is-active={activeRowId === pair.id}
            class:is-editing={editingId === pair.id}
            style={`top:${row.top}px;height:${row.height}px`}
            role="listitem"
            onclick={() => onactive(pair.id, row.pairIndex)}
            ondblclick={() => startEditing(pair.id, pair[side])}
            onkeydown={(event) => {
              if (event.key === "Enter") startEditing(pair.id, pair[side]);
            }}
            tabindex="0"
          >
            <div class="row-inner">
              <div class="row-meta">
                <span class="paragraph-no">
                  {String(row.pairIndex + 1).padStart(4, "0")}
                </span>
                <span class="meta-divider"></span>
                <span>{pair.article}</span>
                {#if row.status === "changed"}
                  <span class="change-flag">
                    <span></span>
                    {side === "left" ? "已修改" : "修订中"}
                  </span>
                {/if}
                {#if editingId !== pair.id}
                  <button
                    type="button"
                    class="edit-button"
                    onclick={(event) => {
                      event.stopPropagation();
                      startEditing(pair.id, pair[side]);
                    }}
                    aria-label={`编辑第 ${row.pairIndex + 1} 段`}
                  >
                    <Icon name="edit" size={13} />
                    编辑
                  </button>
                {:else}
                  <span class="editing-label">
                    <Icon name="edit" size={12} />
                    行内编辑中
                  </span>
                {/if}
              </div>

              {#if editingId === pair.id}
                <textarea
                  class="inline-editor"
                  value={pair[side]}
                  oninput={(event) => onupdate(pair.id, side, event.currentTarget.value)}
                  onblur={stopEditing}
                  onkeydown={handleKeydown}
                  use:autofocus
                  aria-label={`第 ${row.pairIndex + 1} 段正文`}
                ></textarea>
                <div class="edit-hint">Esc 取消 · Ctrl + Enter 完成</div>
              {:else}
                <p class="paragraph-text">
                  {#each sideParts as part}
                    {#if part.changed}
                      <mark>{part.text}</mark>
                    {:else}
                      {part.text}
                    {/if}
                  {/each}
                </p>
              {/if}
            </div>
          </div>
        {/if}
      {/each}
    </div>
  </div>

  <div class="pane-fade" aria-hidden="true"></div>
</section>

<style>
  .editor-pane {
    position: relative;
    display: flex;
    min-width: 0;
    min-height: 0;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 14px;
    background: var(--paper);
    box-shadow: 0 8px 30px rgba(22, 43, 42, 0.05);
  }

  .pane-header {
    position: relative;
    z-index: 4;
    display: flex;
    min-height: 58px;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    border-bottom: 1px solid var(--line-soft);
    padding: 10px 16px;
    background: rgba(252, 252, 248, 0.94);
  }

  .version-meta {
    display: flex;
    min-width: 0;
    align-items: flex-start;
    gap: 10px;
  }

  .version-dot {
    width: 9px;
    height: 9px;
    flex: 0 0 auto;
    margin-top: 6px;
    border-radius: 50%;
    background: #c98a33;
    box-shadow: 0 0 0 4px rgba(201, 138, 51, 0.12);
  }

  [data-side="right"] .version-dot {
    background: #177d6c;
    box-shadow: 0 0 0 4px rgba(23, 125, 108, 0.12);
  }

  .version-line {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .version-line strong {
    font-size: 13px;
    letter-spacing: 0.02em;
  }

  .version-date {
    display: block;
    margin-top: 2px;
    color: var(--ink-muted);
    font-size: 10.5px;
    letter-spacing: 0.02em;
  }

  .editable-badge {
    border: 1px solid var(--line);
    border-radius: 20px;
    padding: 1px 7px;
    color: var(--ink-muted);
    font-size: 9px;
    letter-spacing: 0.08em;
  }

  .pane-stat {
    display: flex;
    flex: 0 0 auto;
    align-items: baseline;
    gap: 5px;
    color: var(--ink-muted);
    font-size: 10.5px;
  }

  .pane-stat strong {
    color: var(--ink);
    font-family: var(--font-mono);
    font-size: 14px;
  }

  .pane-viewport {
    min-height: 0;
    flex: 1;
    overflow-x: hidden;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-color: #bcc6bc transparent;
    scrollbar-width: thin;
  }

  .pane-viewport::-webkit-scrollbar {
    width: 8px;
  }

  .pane-viewport::-webkit-scrollbar-thumb {
    border: 2px solid transparent;
    border-radius: 8px;
    background: #bcc6bc;
    background-clip: padding-box;
  }

  .virtual-canvas {
    position: relative;
    width: 100%;
  }

  .document-row,
  .fold-row {
    position: absolute;
    right: 0;
    left: 0;
    padding: 0 12px;
  }

  .document-row {
    cursor: default;
  }

  .row-inner {
    position: relative;
    height: calc(100% - 8px);
    overflow: hidden;
    border: 1px solid transparent;
    border-radius: 8px;
    padding: 9px 11px 7px;
    transition: background 140ms ease, border-color 140ms ease;
  }

  .document-row:hover .row-inner {
    background: rgba(30, 57, 55, 0.035);
  }

  .document-row.is-active .row-inner {
    border-color: rgba(24, 83, 74, 0.22);
    background: rgba(24, 83, 74, 0.045);
  }

  .document-row.is-changed .row-inner {
    border-left: 2px solid #d19a47;
    background: rgba(201, 138, 51, 0.075);
  }

  [data-side="right"] .document-row.is-changed .row-inner {
    border-left-color: #2a9a85;
    background: rgba(23, 125, 108, 0.07);
  }

  .document-row.is-editing .row-inner {
    z-index: 2;
    border-color: rgba(23, 125, 108, 0.38);
    background: #fffdf6;
    box-shadow: 0 15px 38px rgba(21, 51, 47, 0.16);
  }

  .row-meta {
    display: flex;
    height: 19px;
    align-items: center;
    gap: 7px;
    color: var(--ink-faint);
    font-family: var(--font-mono);
    font-size: 9.5px;
    letter-spacing: 0.03em;
  }

  .paragraph-no {
    color: #8b958d;
    font-variant-numeric: tabular-nums;
  }

  .meta-divider {
    width: 14px;
    height: 1px;
    background: var(--line);
  }

  .change-flag {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: #98702f;
    font-family: var(--font-ui);
    font-size: 9.5px;
  }

  [data-side="right"] .change-flag {
    color: #177d6c;
  }

  .change-flag span {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: currentColor;
  }

  .edit-button,
  .editing-label {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    margin-left: auto;
    font-family: var(--font-ui);
  }

  .edit-button {
    border: 0;
    border-radius: 4px;
    padding: 3px 6px;
    opacity: 0;
    color: var(--ink-muted);
    background: rgba(255, 255, 255, 0.85);
    cursor: pointer;
    transition: opacity 120ms ease, color 120ms ease;
  }

  .document-row:hover .edit-button,
  .edit-button:focus-visible {
    opacity: 1;
  }

  .edit-button:hover {
    color: var(--teal);
  }

  .editing-label {
    color: var(--teal);
  }

  .paragraph-text {
    display: -webkit-box;
    overflow: hidden;
    margin: 3px 0 0;
    color: #2e3835;
    font-family: var(--font-document);
    font-size: 13px;
    line-height: 1.75;
    text-align: justify;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 4;
    line-clamp: 4;
  }

  .paragraph-text mark {
    border-radius: 2px;
    padding: 1px 0;
    color: #6d4914;
    background: rgba(219, 164, 77, 0.38);
  }

  [data-side="right"] .paragraph-text mark {
    color: #0e5f50;
    background: rgba(70, 164, 145, 0.23);
  }

  .inline-editor {
    display: block;
    width: 100%;
    height: 76px;
    resize: none;
    margin-top: 3px;
    border: 0;
    outline: 0;
    color: #28332f;
    background: transparent;
    font-family: var(--font-document);
    font-size: 13px;
    line-height: 1.72;
  }

  .edit-hint {
    position: absolute;
    right: 10px;
    bottom: 5px;
    color: var(--ink-faint);
    font-size: 9px;
    letter-spacing: 0.04em;
  }

  .fold-button {
    display: flex;
    width: 100%;
    height: 34px;
    align-items: center;
    gap: 8px;
    border: 1px dashed #d4d9d1;
    border-radius: 7px;
    padding: 0 12px;
    color: #899188;
    background: rgba(244, 245, 239, 0.6);
    font-family: var(--font-ui);
    font-size: 10.5px;
    cursor: pointer;
    transition: border-color 120ms ease, color 120ms ease;
  }

  .fold-row {
    display: flex;
    align-items: center;
    padding-top: 7px;
  }

  .fold-button:hover {
    border-color: #aeb8ac;
    color: var(--ink-muted);
  }

  .fold-button b {
    color: var(--ink);
    font-family: var(--font-mono);
    font-size: 10px;
  }

  .fold-cap {
    width: 18px;
    height: 1px;
    background: #d7ddd4;
  }

  .fold-action {
    margin-left: auto;
    color: #9aa39a;
  }

  .pane-fade {
    position: absolute;
    right: 1px;
    bottom: 1px;
    left: 1px;
    height: 24px;
    border-radius: 0 0 14px 14px;
    background: linear-gradient(to top, rgba(252, 252, 248, 0.96), transparent);
    pointer-events: none;
  }

  @media (max-width: 760px) {
    .pane-stat {
      display: none;
    }

    .paragraph-text {
      font-size: 12.5px;
    }
  }
</style>
