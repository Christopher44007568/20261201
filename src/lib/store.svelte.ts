import type { AppState, BranchId, Draft, GlossaryTerm, LabelEntry } from './types';
import { emptyEntry } from './types';
import { seedState } from './seed';

const STORAGE_KEY = 'labelbench-state-v1';

export interface PublishResult {
  ok: boolean;
  conflict?: { branch: BranchId; draft: Draft };
}

function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed.published && parsed.branches && parsed.glossary) return parsed;
    }
  } catch {
    /* 数据损坏时回退到种子数据 */
  }
  return seedState();
}

function createStore() {
  let state = $state<AppState>(loadState());
  let activeBranch = $state<BranchId>('edit');

  function persist() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function draftOf(branch: BranchId, entryId: string): Draft | undefined {
    return state.branches[branch][entryId];
  }

  /** 某分支视角下的有效文本：草稿优先，否则已发布基线 */
  function effectiveEntry(branch: BranchId, entryId: string): LabelEntry {
    return draftOf(branch, entryId)?.entry ?? state.published[entryId];
  }

  function entryIds(): string[] {
    return Object.keys(state.published).sort();
  }

  function saveDraft(branch: BranchId, entry: LabelEntry) {
    const existing = state.branches[branch][entry.id];
    state.branches[branch][entry.id] = {
      entry: { ...entry },
      committed: existing?.committed ?? false,
      updatedAt: Date.now(),
    };
    persist();
  }

  function commitDraft(branch: BranchId, entryId: string) {
    const draft = state.branches[branch][entryId];
    if (draft) {
      draft.committed = true;
      draft.updatedAt = Date.now();
      persist();
    }
  }

  function uncommitDraft(branch: BranchId, entryId: string) {
    const draft = state.branches[branch][entryId];
    if (draft) {
      draft.committed = false;
      persist();
    }
  }

  function discardDraft(branch: BranchId, entryId: string) {
    delete state.branches[branch][entryId];
    persist();
  }

  /** 另一分支是否存在尚未提交的草稿（发布保护） */
  function foreignUncommitted(branch: BranchId, entryId: string): Draft | undefined {
    const other: BranchId = branch === 'edit' ? 'review' : 'edit';
    const draft = state.branches[other][entryId];
    return draft && !draft.committed ? draft : undefined;
  }

  /**
   * 逐项发布。若另一分支存在未提交文本则拒绝发布，
   * 保证审查人未提交的稿件不被覆盖。
   */
  function publishEntry(branch: BranchId, entryId: string): PublishResult {
    const draft = state.branches[branch][entryId];
    if (!draft) return { ok: false };
    const other: BranchId = branch === 'edit' ? 'review' : 'edit';
    const foreign = state.branches[other][entryId];
    if (foreign && !foreign.committed) {
      return { ok: false, conflict: { branch: other, draft: foreign } };
    }
    state.published[entryId] = { ...draft.entry };
    delete state.branches[branch][entryId];
    persist();
    return { ok: true };
  }

  function addEntry(id: string): boolean {
    const trimmed = id.trim();
    if (!trimmed || state.published[trimmed]) return false;
    state.published[trimmed] = emptyEntry(trimmed);
    persist();
    return true;
  }

  // ---- 术语表 ----

  function addTerm(term: GlossaryTerm) {
    state.glossary.push(term);
    persist();
  }

  function updateTerm(term: GlossaryTerm) {
    const idx = state.glossary.findIndex((t) => t.id === term.id);
    if (idx >= 0) {
      state.glossary[idx] = { ...term };
      persist();
    }
  }

  function removeTerm(id: string) {
    state.glossary = state.glossary.filter((t) => t.id !== id);
    persist();
  }

  return {
    get state() {
      return state;
    },
    get activeBranch() {
      return activeBranch;
    },
    setActiveBranch(branch: BranchId) {
      activeBranch = branch;
    },
    draftOf,
    effectiveEntry,
    entryIds,
    saveDraft,
    commitDraft,
    uncommitDraft,
    discardDraft,
    foreignUncommitted,
    publishEntry,
    addEntry,
    addTerm,
    updateTerm,
    removeTerm,
  };
}

export const store = createStore();
