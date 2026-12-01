import type {
  IssueStatus,
  IssueType,
  Paragraph,
  ParagraphDraft,
  ReviewIssue,
  TextSelection,
  ViewSnapshot,
  WorkspaceState
} from './types';
import { createEmptyState } from './types';
import { uid } from './id';

export type Listener = (state: WorkspaceState) => void;

const MAX_HISTORY = 60;
const MAX_RETURN_STACK = 60;

export interface IssueInput {
  type: IssueType;
  paragraphId: string;
  selection: TextSelection | null;
  title: string;
  body: string;
  proposedText?: string | null;
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

/**
 * 纯 TypeScript 工作区状态机，不依赖 Svelte/DOM，可直接在 Vitest 中验证。
 * 所有变更都通过 action 方法进行，并向订阅者发布不可变风格的新快照。
 */
export class WorkspaceStore {
  private state: WorkspaceState;
  private listeners = new Set<Listener>();
  private history: WorkspaceState[] = [];

  constructor(initial?: WorkspaceState) {
    this.state = initial ? clone(initial) : createEmptyState();
  }

  getState(): WorkspaceState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  protected commit(next: WorkspaceState, recordHistory = true): void {
    if (recordHistory) {
      this.history.push(clone(this.state));
      if (this.history.length > MAX_HISTORY) this.history.shift();
    }
    next.updatedAt = Date.now();
    this.state = next;
    for (const listener of this.listeners) listener(this.state);
  }

  /** 替换全部状态（IndexedDB 载入时使用），不进入撤销历史 */
  hydrate(state: WorkspaceState): void {
    this.state = clone(state);
    this.history = [];
    for (const listener of this.listeners) listener(this.state);
  }

  // ---------- 文档 ----------

  loadDocument(title: string, paragraphs: Paragraph[], issues: ReviewIssue[]): void {
    const next = createEmptyState(title);
    next.paragraphs = clone(paragraphs);
    next.issues = clone(issues);
    next.queue = issues.filter((issue) => issue.status === 'open').map((issue) => issue.id);
    next.processedCount = issues.filter((issue) => issue.status === 'resolved').length;
    this.commit(next, false);
  }

  // ---------- 草稿（未保存修改） ----------

  updateDraft(paragraphId: string, text: string): void {
    const paragraph = this.state.paragraphs.find((item) => item.id === paragraphId);
    if (!paragraph) return;
    const next = clone(this.state);
    if (text === paragraph.text) {
      delete next.drafts[paragraphId];
    } else {
      const existing = this.state.drafts[paragraphId];
      const draft: ParagraphDraft = {
        paragraphId,
        text,
        baseVersion: existing?.baseVersion ?? paragraph.version,
        updatedAt: Date.now()
      };
      next.drafts[paragraphId] = draft;
    }
    this.commit(next);
  }

  saveDraft(paragraphId: string): boolean {
    const draft = this.state.drafts[paragraphId];
    if (!draft) return false;
    const next = clone(this.state);
    const paragraph = next.paragraphs.find((item) => item.id === paragraphId);
    if (!paragraph) return false;
    paragraph.text = draft.text;
    paragraph.version += 1;
    delete next.drafts[paragraphId];
    this.commit(next);
    return true;
  }

  discardDraft(paragraphId: string): void {
    if (!this.state.drafts[paragraphId]) return;
    const next = clone(this.state);
    delete next.drafts[paragraphId];
    this.commit(next);
  }

  hasUnsavedChanges(): boolean {
    return Object.keys(this.state.drafts).length > 0;
  }

  // ---------- 问题 ----------

  addIssue(input: IssueInput): ReviewIssue {
    const issue: ReviewIssue = {
      id: uid('iss'),
      type: input.type,
      paragraphId: input.paragraphId,
      selection: input.selection,
      title: input.title,
      body: input.body,
      proposedText: input.proposedText ?? null,
      status: 'open',
      createdAt: Date.now(),
      resolvedAt: null,
      resolvedParagraphVersion: null
    };
    const next = clone(this.state);
    next.issues.unshift(issue);
    if (!next.queue.includes(issue.id)) next.queue.push(issue.id);
    next.activeIssueId = issue.id;
    next.activeParagraphId = issue.paragraphId;
    next.activeSelection = issue.selection;
    this.commit(next);
    return issue;
  }

  setIssueStatus(issueId: string, status: IssueStatus): void {
    const next = clone(this.state);
    const issue = next.issues.find((item) => item.id === issueId);
    if (!issue || issue.status === status) return;
    issue.status = status;
    if (status === 'resolved') {
      issue.resolvedAt = Date.now();
      const paragraph = next.paragraphs.find((item) => item.id === issue.paragraphId);
      issue.resolvedParagraphVersion = paragraph?.version ?? null;
      next.processedCount += 1;
      next.queue = next.queue.filter((id) => id !== issueId);
      if (next.activeIssueId === issueId) next.activeIssueId = null;
    } else {
      issue.resolvedAt = null;
      issue.resolvedParagraphVersion = null;
      next.processedCount = Math.max(0, next.processedCount - 1);
      if (!next.queue.includes(issueId)) next.queue.push(issueId);
    }
    this.commit(next);
  }

  /** 采纳修订建议：把建议文本写入正文并保存，问题自动标记为已处理 */
  adoptSuggestion(issueId: string): boolean {
    const issue = this.state.issues.find((item) => item.id === issueId);
    if (!issue || issue.type !== 'suggestion' || issue.proposedText === null) return false;
    const next = clone(this.state);
    const paragraph = next.paragraphs.find((item) => item.id === issue.paragraphId);
    if (!paragraph) return false;
    const draft = next.drafts[issue.paragraphId];
    const source = draft ? draft.text : paragraph.text;
    let nextText: string;
    if (issue.selection) {
      const { start, end } = issue.selection;
      if (start < 0 || end > source.length || start >= end) return false;
      nextText = source.slice(0, start) + issue.proposedText + source.slice(end);
    } else {
      nextText = issue.proposedText;
    }
    paragraph.text = nextText;
    paragraph.version += 1;
    delete next.drafts[issue.paragraphId];
    const target = next.issues.find((item) => item.id === issueId);
    if (target) {
      target.status = 'resolved';
      target.resolvedAt = Date.now();
      target.resolvedParagraphVersion = paragraph.version;
      next.processedCount += 1;
      next.queue = next.queue.filter((id) => id !== issueId);
      if (next.activeIssueId === issueId) next.activeIssueId = null;
    }
    this.commit(next);
    return true;
  }

  // ---------- 本地处理队列 ----------

  rebuildQueue(includeResolved = false): void {
    const next = clone(this.state);
    next.queue = next.issues
      .filter((issue) => includeResolved || issue.status === 'open')
      .map((issue) => issue.id);
    this.commit(next);
  }

  removeFromQueue(issueId: string): void {
    const next = clone(this.state);
    next.queue = next.queue.filter((id) => id !== issueId);
    this.commit(next);
  }

  moveInQueue(issueId: string, direction: -1 | 1): void {
    const next = clone(this.state);
    const index = next.queue.indexOf(issueId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= next.queue.length) return;
    [next.queue[index], next.queue[target]] = [next.queue[target], next.queue[index]];
    this.commit(next);
  }

  // ---------- 视图：跳转 / 返回原位 ----------

  private pushReturnSnapshot(next: WorkspaceState): void {
    const snapshot: ViewSnapshot = {
      id: uid('view'),
      paragraphId: this.state.activeParagraphId,
      selection: this.state.activeSelection ? clone(this.state.activeSelection) : null,
      scrollTop: this.state.scrollAnchor.scrollTop,
      activeIssueId: this.state.activeIssueId,
      createdAt: Date.now()
    };
    next.returnStack = [...this.state.returnStack, snapshot].slice(-MAX_RETURN_STACK);
  }

  /** 跳到某个问题，同时把当前位置压入返回栈（未保存草稿保留在 drafts 中不动） */
  jumpToIssue(issueId: string, pushReturn = true): boolean {
    const issue = this.state.issues.find((item) => item.id === issueId);
    if (!issue) return false;
    const next = clone(this.state);
    if (pushReturn) this.pushReturnSnapshot(next);
    next.activeIssueId = issue.id;
    next.activeParagraphId = issue.paragraphId;
    next.activeSelection = issue.selection ? clone(issue.selection) : null;
    next.scrollAnchor = {
      paragraphId: issue.paragraphId,
      selection: next.activeSelection,
      scrollTop: this.state.scrollAnchor.scrollTop
    };
    this.commit(next);
    return true;
  }

  nextInQueue(): string | null {
    const { queue, activeIssueId } = this.state;
    if (queue.length === 0) return null;
    const currentIndex = activeIssueId ? queue.indexOf(activeIssueId) : -1;
    const nextId = queue[(currentIndex + 1) % queue.length];
    this.jumpToIssue(nextId, true);
    return nextId;
  }

  canReturn(): boolean {
    return this.state.returnStack.length > 0;
  }

  /** 弹出返回栈并恢复跳转前的段落、选区与滚动位置 */
  returnToPrevious(): ViewSnapshot | null {
    const snapshot = this.state.returnStack[this.state.returnStack.length - 1];
    if (!snapshot) return null;
    const next = clone(this.state);
    next.returnStack = this.state.returnStack.slice(0, -1);
    next.activeParagraphId = snapshot.paragraphId;
    next.activeSelection = snapshot.selection ? clone(snapshot.selection) : null;
    next.activeIssueId = snapshot.activeIssueId;
    next.scrollAnchor = {
      paragraphId: snapshot.paragraphId,
      selection: snapshot.selection ? clone(snapshot.selection) : null,
      scrollTop: snapshot.scrollTop
    };
    this.commit(next);
    return snapshot;
  }

  setActiveParagraph(paragraphId: string | null, selection: TextSelection | null = null): void {
    const next = clone(this.state);
    next.activeParagraphId = paragraphId;
    next.activeSelection = selection ? clone(selection) : null;
    this.commit(next);
  }

  recordScroll(scrollTop: number, paragraphId: string | null): void {
    if (
      Math.abs(scrollTop - this.state.scrollAnchor.scrollTop) < 4 &&
      paragraphId === this.state.scrollAnchor.paragraphId
    ) {
      return;
    }
    const next = clone(this.state);
    next.scrollAnchor = {
      scrollTop,
      paragraphId,
      selection: this.state.activeSelection ? clone(this.state.activeSelection) : null
    };
    this.commit(next, false);
  }

  // ---------- 撤销 ----------

  undo(): boolean {
    const previous = this.history.pop();
    if (!previous) return false;
    this.state = previous;
    for (const listener of this.listeners) listener(this.state);
    return true;
  }

  canUndo(): boolean {
    return this.history.length > 0;
  }
}

export function createStore(initial?: WorkspaceState): WorkspaceStore {
  return new WorkspaceStore(initial);
}
