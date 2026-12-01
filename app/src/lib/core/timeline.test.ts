import { describe, expect, it } from 'vitest';
import { buildSeedState } from './seed';
import { ancestorClosure, sortedEvents } from './graph';
import {
  addComment,
  createBranch,
  createTimeline,
  editDocument,
  eventReachableFromBranches,
  headOf,
  mergeBranches,
  restoreAsNewBranch,
  revertEvent
} from './timeline';
import { compareInterval, defaultFilter, applyFilter } from './selectors';

describe('时间线状态机', () => {
  it('创建后包含根 create 事件', () => {
    const state = createTimeline('hello', 'doc');
    expect(Object.keys(state.events)).toHaveLength(1);
    expect(headOf(state, 'br_main').type).toBe('create');
  });

  it('回退生成 revert 事件而不是普通 edit，且恢复为目标事件之前的快照', () => {
    let state = createTimeline('v0');
    const createId = state.rootId;
    state = editDocument(state, 'br_main', 'v1', '第一次修改');
    const editId = headOf(state, 'br_main').id;
    state = editDocument(state, 'br_main', 'v2', '第二次修改');
    const beforeRevertCount = Object.keys(state.events).length;

    state = revertEvent(state, 'br_main', editId, '回退第一次修改');
    const reverted = headOf(state, 'br_main');

    expect(Object.keys(state.events)).toHaveLength(beforeRevertCount + 1);
    expect(reverted.type).toBe('revert');
    expect(reverted.revertTargetId).toBe(editId);
    expect(reverted.snapshot).toBe(state.events[createId].snapshot);
    expect(reverted.snapshot).toBe('v0');
  });

  it('回退不修改原有事件（append-only）', () => {
    let state = createTimeline('v0');
    state = editDocument(state, 'br_main', 'v1', 'm1');
    const m1 = headOf(state, 'br_main').id;
    state = editDocument(state, 'br_main', 'v2', 'm2');
    const snapshotBefore = JSON.stringify(state.events[m1]);
    state = revertEvent(state, 'br_main', m1);
    expect(JSON.stringify(state.events[m1])).toBe(snapshotBefore);
  });

  it('恢复为新分支不覆盖原时间线，并保留祖先关系', () => {
    let state = createTimeline('v0');
    state = editDocument(state, 'br_main', 'v1', 'm1');
    const oldId = headOf(state, 'br_main').id;
    state = editDocument(state, 'br_main', 'v2', 'm2');
    const mainHeadBefore = headOf(state, 'br_main').id;
    const branchCountBefore = Object.keys(state.branches).length;

    const restored = restoreAsNewBranch(state, oldId, 'rescue');
    state = restored.state;

    expect(Object.keys(state.branches)).toHaveLength(branchCountBefore + 1);
    expect(headOf(state, 'br_main').id).toBe(mainHeadBefore);
    const restoreEvent = state.events[restored.eventId];
    expect(restoreEvent.type).toBe('restore');
    expect(restoreEvent.parentIds).toEqual([oldId]);
    expect(restoreEvent.newBranchId).toBe(restored.branchId);
    expect(restoreEvent.snapshot).toBe('v1');
    const ancestors = ancestorClosure(state.events, restored.eventId);
    expect(ancestors.has(oldId)).toBe(true);
    expect(ancestors.has(state.rootId)).toBe(true);
  });

  it('合并事件记录两个父节点（双向来源）并可标记冲突', () => {
    let state = createTimeline(['1', '2', '3'].join('\n'));
    const branched = createBranch(state, 'br_main', 'feat');
    state = branched.state;
    state = editDocument(state, 'br_main', ['1', 'M', '3'].join('\n'), 'main 改');
    state = editDocument(state, branched.branchId, ['1', 'F', '3'].join('\n'), 'feat 改');
    state = mergeBranches(state, 'br_main', branched.branchId);

    const mergeEvent = headOf(state, 'br_main');
    expect(mergeEvent.type).toBe('merge');
    expect(mergeEvent.parentIds).toHaveLength(2);
    expect(mergeEvent.conflict).toBe(true);
  });

  it('无冲突合并自动整合两侧修改', () => {
    let state = createTimeline(['1', '2', '3'].join('\n'));
    const branched = createBranch(state, 'br_main', 'feat');
    state = branched.state;
    state = editDocument(state, 'br_main', ['1', 'two', '3'].join('\n'), 'main 改');
    state = editDocument(state, branched.branchId, ['1', '2', '3', '4'].join('\n'), 'feat 改');
    state = mergeBranches(state, 'br_main', branched.branchId);
    const mergeEvent = headOf(state, 'br_main');
    expect(mergeEvent.conflict).toBe(false);
    expect(mergeEvent.snapshot.split('\n')).toEqual(['1', 'two', '3', '4']);
  });
});

describe('筛选与跨分支区间（验收要求）', () => {
  it('跨多个分支选择区间时只显示可达事件', () => {
    const state = buildSeedState();
    const releaseBranch = Object.values(state.branches).find((b) => b.name === 'release-1.0')!;
    const featureBranch = Object.values(state.branches).find((b) => b.name === 'feature-批注')!;
    const interval = compareInterval(
      state.events,
      featureBranch.headId,
      releaseBranch.headId
    );

    const reachable = interval.reachableIds;
    for (const event of interval.events) {
      expect(reachable.has(event.id)).toBe(true);
    }
    const allEvents = sortedEvents(state.events);
    const hidden = allEvents.filter((event) => !reachable.has(event.id));
    expect(hidden.length).toBeGreaterThan(0);
    expect(hidden.every((event) => event.branchId === 'br_main')).toBe(true);
    expect(eventReachableFromBranches(
      state.events,
      state.branches,
      [featureBranch.id, releaseBranch.id],
      hidden[0].id
    )).toBe(false);
    expect(eventReachableFromBranches(
      state.events,
      state.branches,
      ['br_main', featureBranch.id, releaseBranch.id],
      hidden[0].id
    )).toBe(true);
  });

  it('区间比较能区分仅 A / 仅 B / 共同祖先事件', () => {
    const state = buildSeedState();
    const releaseBranch = Object.values(state.branches).find((b) => b.name === 'release-1.0')!;
    const interval = compareInterval(
      state.events,
      headOf(state, 'br_main').id,
      releaseBranch.headId
    );
    expect(interval.common.has(state.rootId)).toBe(true);
    expect([...interval.onlyB].length).toBeGreaterThan(0);
    expect([...interval.onlyA].length).toBeGreaterThan(0);
  });

  it('筛选不改变数据，且空筛选返回全部', () => {
    const state = buildSeedState();
    const before = JSON.stringify(state);
    const all = applyFilter(state.events, defaultFilter());
    expect(all).toHaveLength(Object.keys(state.events).length);
    const commentsOnly = applyFilter(state.events, {
      ...defaultFilter(),
      types: new Set(['comment'])
    });
    expect(commentsOnly.every((event) => event.type === 'comment')).toBe(true);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('revert 事件不会被 edit 筛选误收', () => {
    const state = buildSeedState();
    const edits = applyFilter(state.events, { ...defaultFilter(), types: new Set(['edit']) });
    expect(edits.some((event) => event.type === 'revert')).toBe(false);
    const reverts = applyFilter(state.events, { ...defaultFilter(), types: new Set(['revert']) });
    expect(reverts.length).toBeGreaterThan(0);
  });

  it('批注事件保持文档快照不变', () => {
    let state = createTimeline('same');
    state = addComment(state, 'br_main', '一条意见');
    expect(headOf(state, 'br_main').snapshot).toBe('same');
  });
});
