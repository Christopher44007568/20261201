<script lang="ts">
  import { ISSUE_TYPE_LABELS, type Paragraph, type ReviewIssue, type TextSelection } from '../core/types';

  interface Props {
    paragraph: Paragraph;
    issues: ReviewIssue[];
    draftText: string | null;
    active: boolean;
    activeIssue: ReviewIssue | null;
    activeSelection: TextSelection | null;
    onDraft: (paragraphId: string, text: string) => void;
    onSave: (paragraphId: string) => void;
    onDiscard: (paragraphId: string) => void;
    onSelect: (paragraphId: string, selection: TextSelection | null) => void;
    onFocusParagraph: (paragraphId: string) => void;
    onOpenIssue: (issueId: string) => void;
  }

  let {
    paragraph,
    issues,
    draftText,
    active,
    activeIssue,
    activeSelection,
    onDraft,
    onSave,
    onDiscard,
    onSelect,
    onFocusParagraph,
    onOpenIssue
  }: Props = $props();

  let textarea: HTMLTextAreaElement | undefined = $state();
  let localText = $state('');
  const externalText = $derived(draftText ?? paragraph.text);

  $effect(() => {
    const external = externalText;
    if (external !== localText && document.activeElement !== textarea) {
      localText = external;
    }
  });

  $effect(() => {
    const element = textarea;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${element.scrollHeight}px`;
  });

  let lastRestoredKey = '';
  $effect(() => {
    const element = textarea;
    const selection = active ? activeSelection : null;
    if (!element || !selection) return;
    const key = `${paragraph.id}:${selection.start}:${selection.end}`;
    if (key === lastRestoredKey) return;
    lastRestoredKey = key;
    queueMicrotask(() => {
      if (document.activeElement !== element) {
        element.setSelectionRange(
          Math.min(selection.start, element.value.length),
          Math.min(selection.end, element.value.length)
        );
      }
    });
  });

  const dirty = $derived(localText !== paragraph.text);

  function emitSelection() {
    const element = textarea;
    if (!element || element.selectionStart === element.selectionEnd) {
      onSelect(paragraph.id, null);
      return;
    }
    onSelect(paragraph.id, {
      start: element.selectionStart,
      end: element.selectionEnd
    });
  }

  const highlightIssue = $derived(
    activeIssue && activeIssue.paragraphId === paragraph.id ? activeIssue : null
  );
</script>

<article
  class="paragraph"
  class:active
  data-paragraph-id={paragraph.id}
  data-version={paragraph.version}
>
  <header>
    <span class="pid">{paragraph.id}</span>
    {#each issues as issue (issue.id)}
      <button
        class="marker {issue.type} {issue.status === 'resolved' ? 'resolved' : ''}"
        title={issue.title}
        onclick={() => onOpenIssue(issue.id)}
      >
        <span class="badge {issue.type}">{ISSUE_TYPE_LABELS[issue.type]}</span>
        {issue.title}
      </button>
    {/each}
    {#if dirty}
      <span class="dirty">● 未保存</span>
    {/if}
    <span class="grow"></span>
    <span class="version">v{paragraph.version}</span>
    {#if dirty}
      <button onclick={() => onSave(paragraph.id)}>保存</button>
      <button class="danger" onclick={() => onDiscard(paragraph.id)}>放弃</button>
    {/if}
  </header>
  <div class="editor-wrap" class:has-highlight={highlightIssue?.selection}>
    <textarea
      bind:this={textarea}
      bind:value={localText}
      rows={1}
      oninput={() => onDraft(paragraph.id, localText)}
      onselect={emitSelection}
      onfocus={() => onFocusParagraph(paragraph.id)}
      onkeyup={emitSelection}
      onclick={emitSelection}
    ></textarea>
  </div>
  {#if highlightIssue?.selection}
    <footer class="hint">
      当前问题选区：字符 {highlightIssue.selection.start}–{highlightIssue.selection.end}
    </footer>
  {/if}
</article>

<style>
  .paragraph {
    margin: 0 0 14px;
    padding: 10px 14px 12px;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 10px;
    scroll-margin-top: 12px;
  }

  .paragraph.active {
    border-color: var(--accent);
    box-shadow: 0 0 0 2px var(--accent-soft);
  }

  header {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 6px;
    flex-wrap: wrap;
  }

  .pid {
    color: var(--muted);
    font-size: 12px;
  }

  .marker {
    padding: 1px 6px;
    font-size: 12px;
    display: inline-flex;
    gap: 4px;
    align-items: center;
  }

  .marker.resolved {
    opacity: 0.55;
  }

  .dirty {
    color: var(--danger);
    font-size: 12px;
  }

  .grow {
    flex: 1;
  }

  .version {
    color: var(--muted);
    font-size: 12px;
  }

  textarea {
    width: 100%;
    border: none;
    resize: none;
    outline: none;
    line-height: 1.85;
    background: transparent;
    color: var(--ink);
    padding: 2px 0;
  }

  .hint {
    margin-top: 6px;
    color: var(--accent);
    font-size: 12px;
  }
</style>
