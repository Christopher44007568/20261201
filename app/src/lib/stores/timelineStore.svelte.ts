import { buildSeedState } from '../core/seed';
import { clearState, loadState, saveState } from '../core/storage';
import {
  addComment,
  createBranch,
  editDocument,
  headOf,
  mergeBranches,
  restoreAsNewBranch,
  revertEvent,
  switchBranch
} from '../core/timeline';
import { defaultFilter } from '../core/selectors';
import type { DocTimelineState, EventFilter, EventType } from '../core/types';

/**
 * 全局应用状态。比较状态（compareA/B）与筛选状态（filter）相互独立，
 * 因此取消比较不会影响当前文档与筛选。
 */
export class TimelineStore {
  doc = $state<DocTimelineState>(loadState() ?? buildSeedState());
  filter = $state<EventFilter>(defaultFilter());
  compareA = $state<string | null>(null);
  compareB = $state<string | null>(null);
  selectedEventId = $state<string | null>(null);

  constructor() {
    this.selectedEventId = this.doc.branches[this.doc.currentBranchId].headId;
  }

  #persist(): void {
    saveState(this.doc);
  }

  get currentBranchId(): string {
    return this.doc.currentBranchId;
  }

  get currentHead() {
    return headOf(this.doc, this.doc.currentBranchId);
  }

  get comparing(): boolean {
    return this.compareA !== null && this.compareB !== null;
  }

  selectEvent(id: string): void {
    this.selectedEventId = id;
  }

  switchBranch(branchId: string): void {
    this.doc = switchBranch(this.doc, branchId);
    this.selectedEventId = this.doc.branches[branchId].headId;
    this.#persist();
  }

  saveEdit(text: string, title: string): void {
    this.doc = editDocument(this.doc, this.doc.currentBranchId, text, title);
    this.selectedEventId = this.doc.branches[this.doc.currentBranchId].headId;
    this.#persist();
  }

  saveComment(note: string): void {
    this.doc = addComment(this.doc, this.doc.currentBranchId, note);
    this.selectedEventId = this.doc.branches[this.doc.currentBranchId].headId;
    this.#persist();
  }

  createBranch(name: string): void {
    const result = createBranch(this.doc, this.doc.currentBranchId, name);
    this.doc = result.state;
    this.doc = switchBranch(this.doc, result.branchId);
    this.selectedEventId = this.doc.branches[result.branchId].headId;
    this.#persist();
  }

  mergeFrom(sourceBranchId: string): void {
    this.doc = mergeBranches(this.doc, this.doc.currentBranchId, sourceBranchId);
    this.selectedEventId = this.doc.branches[this.doc.currentBranchId].headId;
    this.#persist();
  }

  revert(targetEventId: string): void {
    this.doc = revertEvent(this.doc, this.doc.currentBranchId, targetEventId);
    this.selectedEventId = this.doc.branches[this.doc.currentBranchId].headId;
    this.#persist();
  }

  restoreAsBranch(sourceEventId: string, branchName: string): void {
    const result = restoreAsNewBranch(this.doc, sourceEventId, branchName);
    this.doc = result.state;
    this.doc = switchBranch(this.doc, result.branchId);
    this.selectedEventId = result.eventId;
    this.#persist();
  }

  toggleTypeFilter(type: EventType): void {
    const next = new Set(this.filter.types);
    if (next.has(type)) next.delete(type);
    else next.add(type);
    this.filter.types = next;
  }

  toggleBranchFilter(branchId: string): void {
    const next = new Set(this.filter.branchIds);
    if (next.has(branchId)) next.delete(branchId);
    else next.add(branchId);
    this.filter.branchIds = next;
  }

  setFilterText(text: string): void {
    this.filter.text = text;
  }

  resetFilter(): void {
    this.filter = defaultFilter();
  }

  /** 选择比较端点；不修改任何文档数据或筛选条件。 */
  pickCompareEndpoint(eventId: string): void {
    if (this.compareA === null) {
      this.compareA = eventId;
      return;
    }
    if (this.compareB === null && eventId !== this.compareA) {
      this.compareB = eventId;
    }
  }

  /** 取消比较只清空比较端点，文档、分支与筛选状态保持不变。 */
  cancelCompare(): void {
    this.compareA = null;
    this.compareB = null;
  }

  resetCompareSelection(): void {
    this.compareA = null;
    this.compareB = null;
  }

  resetAllData(): void {
    clearState();
    this.doc = buildSeedState();
    this.filter = defaultFilter();
    this.compareA = null;
    this.compareB = null;
    this.selectedEventId = this.doc.branches[this.doc.currentBranchId].headId;
    this.#persist();
  }
}

export const timelineStore = new TimelineStore();
