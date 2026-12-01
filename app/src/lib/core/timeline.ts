import { makeId } from './id';
import { ancestorClosure, mergeBase, type EventMap } from './graph';
import { threeWayMerge } from './diff';
import { BRANCH_COLORS, type Branch, type DocTimelineState, type TimelineEvent } from './types';

function clone(state: DocTimelineState): DocTimelineState {
  return {
    ...state,
    branches: Object.fromEntries(
      Object.entries(state.branches).map(([id, branch]) => [id, { ...branch }])
    ),
    events: Object.fromEntries(
      Object.entries(state.events).map(([id, event]) => [
        id,
        { ...event, parentIds: [...event.parentIds] }
      ])
    )
  };
}

function appendEvent(
  state: DocTimelineState,
  event: Omit<TimelineEvent, 'id' | 'seq' | 'timestamp'>
): DocTimelineState {
  const next = clone(state);
  const id = makeId('evt');
  const full: TimelineEvent = {
    ...event,
    id,
    seq: next.seqCounter + 1,
    timestamp: Date.now()
  };
  next.events[id] = full;
  next.seqCounter = full.seq;
  next.branches[full.branchId].headId = id;
  next.updatedAt = full.timestamp;
  return next;
}

export function createTimeline(initialText: string, docTitle = '未命名文档'): DocTimelineState {
  const now = Date.now();
  const mainId = 'br_main';
  const rootId = 'evt_root';
  const branch: Branch = {
    id: mainId,
    name: 'main',
    color: BRANCH_COLORS[0],
    createdAt: now,
    headId: rootId
  };
  const root: TimelineEvent = {
    id: rootId,
    seq: 1,
    type: 'create',
    branchId: mainId,
    parentIds: [],
    timestamp: now,
    title: `创建文档：${docTitle}`,
    snapshot: initialText
  };
  return {
    version: 1,
    branches: { [mainId]: branch },
    events: { [rootId]: root },
    rootId,
    seqCounter: 1,
    currentBranchId: mainId,
    updatedAt: now
  };
}

export function headOf(state: DocTimelineState, branchId: string): TimelineEvent {
  const headId = state.branches[branchId].headId;
  return state.events[headId];
}

export function editDocument(
  state: DocTimelineState,
  branchId: string,
  newText: string,
  title: string
): DocTimelineState {
  const parent = headOf(state, branchId);
  if (newText === parent.snapshot) return state;
  return appendEvent(state, {
    type: 'edit',
    branchId,
    parentIds: [parent.id],
    title,
    snapshot: newText
  });
}

/** 批注不修改文档内容，快照与父节点一致。 */
export function addComment(
  state: DocTimelineState,
  branchId: string,
  note: string,
  title = '新增批注'
): DocTimelineState {
  const parent = headOf(state, branchId);
  return appendEvent(state, {
    type: 'comment',
    branchId,
    parentIds: [parent.id],
    title,
    note,
    snapshot: parent.snapshot
  });
}

export function createBranch(
  state: DocTimelineState,
  fromBranchId: string,
  name: string
): { state: DocTimelineState; branchId: string } {
  const source = headOf(state, fromBranchId);
  const branchId = makeId('br');
  const colorIndex = Object.keys(state.branches).length % BRANCH_COLORS.length;
  const next = clone(state);
  next.branches[branchId] = {
    id: branchId,
    name,
    color: BRANCH_COLORS[colorIndex],
    createdAt: Date.now(),
    createdFromEventId: source.id,
    headId: source.id
  };
  next.updatedAt = Date.now();
  return { state: next, branchId };
}

/**
 * 回退：在当前分支追加一个 revert 事件，把文档恢复为“目标事件发生之前”的快照。
 * revert 是独立事件类型，不会被当作普通 edit；原时间线保持不变。
 */
export function revertEvent(
  state: DocTimelineState,
  branchId: string,
  targetId: string,
  title = '回退历史修改'
): DocTimelineState {
  const target = state.events[targetId];
  if (!target || target.parentIds.length === 0) {
    throw new Error('根事件不可回退');
  }
  const parent = headOf(state, branchId);
  const beforeTarget = state.events[target.parentIds[0]];
  return appendEvent(state, {
    type: 'revert',
    branchId,
    parentIds: [parent.id],
    title,
    snapshot: beforeTarget.snapshot,
    revertTargetId: targetId
  });
}

/**
 * 从任意事件恢复为新分支：新分支起点为来源事件，restore 事件以来源事件为父，
 * 因此祖先关系完整保留，且绝不覆盖原有任何事件与分支。
 */
export function restoreAsNewBranch(
  state: DocTimelineState,
  sourceEventId: string,
  branchName: string
): { state: DocTimelineState; branchId: string; eventId: string } {
  const source = state.events[sourceEventId];
  if (!source) throw new Error('来源事件不存在');
  const branchId = makeId('br');
  const colorIndex = Object.keys(state.branches).length % BRANCH_COLORS.length;

  const next = clone(state);
  next.branches[branchId] = {
    id: branchId,
    name: branchName,
    color: BRANCH_COLORS[colorIndex],
    createdAt: Date.now(),
    createdFromEventId: sourceEventId,
    headId: sourceEventId
  };

  const restored = appendEvent(next, {
    type: 'restore',
    branchId,
    parentIds: [sourceEventId],
    title: `从「${source.title}」恢复为新分支`,
    snapshot: source.snapshot,
    restoredFromId: sourceEventId,
    newBranchId: branchId
  });
  return {
    state: restored,
    branchId,
    eventId: restored.branches[branchId].headId
  };
}

/**
 * 双向来源合并：把 sourceBranch 合并进 targetBranch。
 * 以 merge base 做三方合并，merge 事件记录两个父节点，完整保留双向来源。
 */
export function mergeBranches(
  state: DocTimelineState,
  targetBranchId: string,
  sourceBranchId: string
): DocTimelineState {
  if (targetBranchId === sourceBranchId) {
    throw new Error('不能合并同一分支');
  }
  const targetHead = headOf(state, targetBranchId);
  const sourceHead = headOf(state, sourceBranchId);
  const baseId = mergeBase(state.events, targetHead.id, sourceHead.id);
  if (!baseId) throw new Error('两个分支没有共同祖先');

  const base = state.events[baseId];
  const result = threeWayMerge(base.snapshot, targetHead.snapshot, sourceHead.snapshot);

  return appendEvent(state, {
    type: 'merge',
    branchId: targetBranchId,
    parentIds: [targetHead.id, sourceHead.id],
    title: `合并 ${state.branches[sourceBranchId].name} → ${state.branches[targetBranchId].name}`,
    snapshot: result.text,
    mergeBaseId: baseId,
    conflict: result.conflict
  });
}

export function switchBranch(state: DocTimelineState, branchId: string): DocTimelineState {
  if (!state.branches[branchId]) throw new Error('分支不存在');
  return { ...state, currentBranchId: branchId };
}

/** 事件是否可在给定分支集合内从其分支末端到达。 */
export function eventReachableFromBranches(
  events: EventMap,
  branches: Record<string, Branch>,
  branchIds: string[],
  eventId: string
): boolean {
  const heads = branchIds.map((id) => branches[id].headId);
  const reachable = new Set<string>();
  for (const head of heads) {
    for (const ancestor of ancestorClosure(events, head)) reachable.add(ancestor);
  }
  return reachable.has(eventId);
}
