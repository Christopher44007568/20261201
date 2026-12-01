import { LitElement, css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { StoreController } from '../state/lit-controller.js';
import type { RebuiltChapter } from '../core/types.js';
import './virtual-list.js';

interface FlatRow {
  id: string;
  depth: number;
  chapter: RebuiltChapter;
  hasChildren: boolean;
}

@customElement('tree-panel')
export class TreePanel extends LitElement {
  static override styles = css`
    .toolbar {
      display: flex;
      gap: 8px;
      margin-bottom: 10px;
      align-items: center;
      flex-wrap: wrap;
    }
    .count {
      font-size: 12px;
      color: var(--muted);
      margin-left: auto;
    }
    .title {
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .toggle {
      width: 20px;
      flex: 0 0 auto;
      background: none;
      border: none;
      padding: 0;
      color: var(--muted);
    }
    .pill {
      font-size: 11px;
      background: var(--info-soft);
      color: var(--info);
      border-radius: 999px;
      padding: 1px 8px;
      flex: 0 0 auto;
    }
    .pill.placeholder {
      background: var(--accent-soft);
      color: var(--placeholder);
    }
    .mono-id {
      color: var(--muted);
      flex: 0 0 auto;
    }
  `;

  private store = new StoreController(this);
  @state() private collapsed = new Set<string>();

  private flatten(): FlatRow[] {
    const result = this.store.state.result;
    if (!result) return [];
    const chapterMap = new Map(result.chapters.map((chapter) => [chapter.id, chapter]));
    const rows: FlatRow[] = [];
    const walk = (id: string, depth: number): void => {
      const chapter = chapterMap.get(id)!;
      rows.push({ id, depth, chapter, hasChildren: chapter.childIds.length > 0 });
      if (this.collapsed.has(id)) return;
      for (const childId of chapter.childIds) {
        walk(childId, depth + 1);
      }
    };
    for (const rootId of result.rootChapterIds) {
      walk(rootId, 0);
    }
    return rows;
  }

  private toggle(id: string): void {
    const next = new Set(this.collapsed);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.collapsed = next;
  }

  override render() {
    const result = this.store.state.result;
    if (!result) return html`<p class="muted">重建后在此浏览分段树。</p>`;
    const rows = this.flatten();

    return html`
      <div class="toolbar">
        <button @click=${() => (this.collapsed = new Set())}>全部展开</button>
        <button
          @click=${() =>
            (this.collapsed = new Set(
              result.chapters.filter((chapter) => chapter.childIds.length > 0).map((chapter) => chapter.id),
            ))}
        >
          全部折叠
        </button>
        <span class="count"
          >可见 ${rows.length.toLocaleString()} / ${result.chapters.length.toLocaleString()} 章节</span
        >
      </div>
      <virtual-list
        .items=${rows}
        .renderRow=${(row: FlatRow) => this.renderRow(row)}
        .rowHeight=${36}
        .viewportHeight=${460}
      ></virtual-list>
    `;
  }

  private renderRow(row: FlatRow) {
    const { chapter, depth, hasChildren } = row;
    return html`
      <span
        class="toggle"
        style="margin-left: ${depth * 18}px"
        @click=${() => hasChildren && this.toggle(chapter.id)}
      >
        ${hasChildren ? (this.collapsed.has(chapter.id) ? '▶' : '▼') : '·'}
      </span>
      <span class="title" style="flex: 1; min-width: 0">${chapter.title}</span>
      ${chapter.isPlaceholder ? html`<span class="pill placeholder">占位</span>` : null}
      <span class="pill">${chapter.subtreeParagraphCount} 段</span>
      <span class="mono-id mono">${chapter.id}</span>
    `;
  }
}
