import { resolveAnchor } from './anchor';
import { contentHash } from './hash';
import { makeId } from './text';
import type {
  Anchor,
  AnchorEvent,
  AnchorResolution,
  Comment,
  CommentStatus,
  DocVersion,
  PersistedState,
  ResolvedRange,
} from './types';

const STORAGE_KEY = 'review-anchor-board:v1';

export function loadState(): PersistedState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedState;
    if (parsed.schemaVersion !== 1) return null;
    for (const version of parsed.versions) {
      if (!version.committedHash) {
        version.committedHash = version.contentHash;
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveState(state: PersistedState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function clearStorage(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export function createVersion(
  text: string,
  label: string,
  reason: DocVersion['reason'],
  restoredFromId: string | null = null,
): DocVersion {
  const hash = contentHash(text);
  return {
    id: makeId('ver'),
    label,
    reason,
    createdAt: Date.now(),
    text,
    contentHash: hash,
    restoredFromId,
    committedHash: hash,
  };
}

export function addComment(
  state: PersistedState,
  anchor: Anchor,
  author: string,
  body: string,
  versionId: string,
): { state: PersistedState; comment: Comment } {
  const now = Date.now();
  const comment: Comment = {
    id: makeId('cmt'),
    anchor,
    author,
    body,
    createdAt: now,
    updatedAt: now,
    status: 'open',
    events: [
      {
        at: now,
        versionId,
        state: 'exact',
        detail: '批注创建',
        range: {
          start: anchor.startOffset,
          end: anchor.endOffset,
          paragraphIndex: anchor.paragraphIndex,
        },
      },
    ],
  };
  return {
    state: { ...state, comments: [...state.comments, comment] },
    comment,
  };
}

export function updateCommentBody(
  state: PersistedState,
  commentId: string,
  body: string,
): PersistedState {
  return {
    ...state,
    comments: state.comments.map((c) =>
      c.id === commentId ? { ...c, body, updatedAt: Date.now() } : c,
    ),
  };
}

export function setCommentStatus(
  state: PersistedState,
  commentId: string,
  status: CommentStatus,
): PersistedState {
  return {
    ...state,
    comments: state.comments.map((c) =>
      c.id === commentId ? { ...c, status, updatedAt: Date.now() } : c,
    ),
  };
}

export function reanchorComment(
  state: PersistedState,
  commentId: string,
  anchor: Anchor,
  range: ResolvedRange,
  versionId: string,
  detail: string,
): PersistedState {
  const event: AnchorEvent = {
    at: Date.now(),
    versionId,
    state: 'exact',
    detail,
    range,
  };
  return {
    ...state,
    comments: state.comments.map((c) =>
      c.id === commentId
        ? { ...c, anchor, updatedAt: event.at, events: [...c.events, event] }
        : c,
    ),
  };
}

export function recordResolutionEvent(
  state: PersistedState,
  commentId: string,
  resolution: AnchorResolution,
  versionId: string,
): PersistedState {
  const target = state.comments.find((c) => c.id === commentId);
  if (!target) return state;
  const last = target.events[target.events.length - 1];
  if (
    last &&
    last.versionId === versionId &&
    last.state === resolution.state &&
    JSON.stringify(last.range) === JSON.stringify(resolution.range)
  ) {
    return state;
  }
  const event: AnchorEvent = {
    at: Date.now(),
    versionId,
    state: resolution.state,
    detail: resolution.reason,
    range: resolution.range,
  };
  return {
    ...state,
    comments: state.comments.map((c) =>
      c.id === commentId
        ? { ...c, events: [...c.events, event] }
        : c,
    ),
  };
}

/** 在指定文档文本上解析全部批注，顺序与输入一致，纯函数可重复 */
export function resolveAll(
  comments: Comment[],
  docText: string,
): Map<string, AnchorResolution> {
  const map = new Map<string, AnchorResolution>();
  for (const comment of comments) {
    map.set(comment.id, resolveAnchor(comment.anchor, docText));
  }
  return map;
}

export interface FilterOptions {
  authors: string[];
  statuses: CommentStatus[];
}

export function filterComments(
  comments: Comment[],
  filters: FilterOptions,
): Comment[] {
  return comments.filter(
    (c) =>
      (filters.authors.length === 0 || filters.authors.includes(c.author)) &&
      (filters.statuses.length === 0 || filters.statuses.includes(c.status)),
  );
}

/**
 * 队列：按状态优先级（待处理 > 进行中 > 其他），再按创建时间排序。
 * 失效/歧义锚点始终排在最前，避免被静默跳过。
 */
export function buildQueue(
  comments: Comment[],
  resolutions: Map<string, AnchorResolution>,
): Comment[] {
  const statusRank: Record<CommentStatus, number> = {
    open: 0,
    'in-progress': 1,
    rejected: 2,
    resolved: 3,
  };
  const stateRank = (comment: Comment): number => {
    const state = resolutions.get(comment.id)?.state;
    if (state === 'orphan') return 0;
    if (state === 'ambiguous') return 1;
    return 2;
  };
  return [...comments].sort(
    (a, b) =>
      stateRank(a) - stateRank(b) ||
      statusRank[a.status] - statusRank[b.status] ||
      a.createdAt - b.createdAt,
  );
}

export function restoreVersion(
  state: PersistedState,
  version: DocVersion,
): { state: PersistedState; version: DocVersion } {
  const snapshot = createVersion(
    version.text,
    `恢复自：${version.label}`,
    'restore',
    version.id,
  );
  return {
    state: { ...state, versions: [...state.versions, snapshot] },
    version: snapshot,
  };
}

export function appendVersionIfChanged(
  state: PersistedState,
  text: string,
  label: string,
): { state: PersistedState; version: DocVersion } | null {
  const latest = state.versions[state.versions.length - 1];
  if (latest && latest.committedHash === contentHash(text)) {
    return null;
  }
  const version = createVersion(text, label, 'snapshot');
  return {
    state: { ...state, versions: [...state.versions, version] },
    version,
  };
}
