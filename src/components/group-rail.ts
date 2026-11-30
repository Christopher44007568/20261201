import type { RecordGroup } from '../types';
import { compactId, escapeHtml } from './utils';

export interface GroupSummary {
  group: RecordGroup;
  confirmedCount: number;
  totalFields: number;
  conflictCount: number;
  complete: boolean;
}

export class GroupRail extends HTMLElement {
  private summaries: GroupSummary[] = [];
  private selectedGroupId: string | null = null;

  connectedCallback(): void {
    this.addEventListener('click', this.handleClick);
    this.render();
  }

  disconnectedCallback(): void {
    this.removeEventListener('click', this.handleClick);
  }

  setData(summaries: GroupSummary[], selectedGroupId: string | null): void {
    this.summaries = summaries;
    this.selectedGroupId = selectedGroupId;
    this.render();
  }

  private handleClick = (event: Event): void => {
    const button = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-group-id]',
    );
    if (!button) return;
    this.dispatchEvent(
      new CustomEvent<string>('group-select', {
        detail: button.dataset.groupId ?? '',
        bubbles: true,
        composed: true,
      }),
    );
  };

  private render(): void {
    this.innerHTML = `
      <section class="group-rail panel" aria-labelledby="groups-title">
        <div class="panel-heading panel-heading--tight">
          <div>
            <p class="eyebrow">ALIGNED GROUPS</p>
            <h2 id="groups-title">对齐分组</h2>
          </div>
          <span class="count-badge">${this.summaries.length}</span>
        </div>
        <div class="group-list" role="list">
          ${this.summaries
            .map((summary, index) => {
              const { group } = summary;
              const selected = group.id === this.selectedGroupId;
              const manyToMany = group.a.length > 1 && group.b.length > 1;
              const oneToMany =
                group.a.length > 1 || group.b.length > 1 || group.baseline.length > 1;
              const relation = manyToMany
                ? '多对多'
                : oneToMany
                  ? '一对多'
                  : '一对一';
              const progress = Math.round(
                (summary.confirmedCount / summary.totalFields) * 100,
              );
              return `
                <button
                  class="group-card ${selected ? 'is-selected' : ''}"
                  data-group-id="${group.id}"
                  role="listitem"
                  aria-pressed="${selected}"
                >
                  <span class="group-card__index">${String(index + 1).padStart(2, '0')}</span>
                  <span class="group-card__body">
                    <span class="group-card__key">${escapeHtml(group.keyValues.join(' · '))}</span>
                    <span class="group-card__meta">
                      <span>${compactId(group.id)}</span>
                      <span class="relation-tag ${manyToMany ? 'is-many' : ''}">${relation}</span>
                      ${
                        summary.complete
                          ? '<span class="mini-status is-complete">完整</span>'
                          : summary.conflictCount
                            ? `<span class="mini-status is-conflict">${summary.conflictCount} 冲突</span>`
                            : '<span class="mini-status">待选源</span>'
                      }
                    </span>
                    <span class="group-card__sources">
                      <span>BASE <b>${group.baseline.length}</b></span>
                      <span class="is-a">A <b>${group.a.length}</b></span>
                      <span class="is-b">B <b>${group.b.length}</b></span>
                    </span>
                  </span>
                  <span class="group-card__progress" style="--progress:${progress}%">
                    <i></i>
                  </span>
                </button>`;
            })
            .join('')}
        </div>
        <div class="rail-legend">
          <span><i class="dot dot--base"></i>基线</span>
          <span><i class="dot dot--a"></i>来源 A</span>
          <span><i class="dot dot--b"></i>来源 B</span>
        </div>
      </section>
    `;
  }
}

customElements.define('group-rail', GroupRail);
