// @vitest-environment jsdom
import { describe, beforeEach, expect, it } from 'vitest';
import { mount, tick, unmount } from 'svelte';
import App from './App.svelte';
import { timelineStore } from './lib/stores/timelineStore.svelte';
import { buildSeedState } from './lib/core/seed';
import { headOf } from './lib/core/timeline';
import { computeLayout } from './lib/core/layout';
import { ancestorClosure } from './lib/core/graph';

function mountApp(): HTMLElement {
  document.body.innerHTML = '<div id="app"></div>';
  const target = document.getElementById('app') as HTMLElement;
  (target as { __app?: ReturnType<typeof mount> }).__app = mount(App, { target });
  return target;
}

function unmountApp(target: HTMLElement): void {
  const app = (target as { __app?: ReturnType<typeof mount> }).__app;
  if (app) unmount(app);
}

async function settle(): Promise<void> {
  await tick();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('App 组件冒烟（jsdom）', () => {
  beforeEach(() => {
    localStorage.clear();
    timelineStore.doc = buildSeedState();
    timelineStore.resetFilter();
    timelineStore.resetCompareSelection();
    document.body.innerHTML = '';
  });

  it('渲染全部事件节点与分支', () => {
    const target = mountApp();
    const eventCount = Object.keys(timelineStore.doc.events).length;
    expect(target.querySelectorAll('.node-card').length).toBe(eventCount);
    expect(target.textContent).toContain('分支感知文档版本时间线');
    unmountApp(target);
  });

  it('类型筛选只显示选中类型，且 revert 不被当作 edit', async () => {
    const target = mountApp();
    timelineStore.toggleTypeFilter('revert');
    await settle();
    const visible = target.querySelectorAll('.node-slot:not(.dimmed)');
    expect(visible.length).toBeGreaterThan(0);
    for (const node of visible) {
      expect(node.querySelector('[class*="type-revert"]')).not.toBeNull();
    }
    expect(target.querySelector('.node-slot:not(.dimmed) .type-edit')).toBeNull();
  });

  it('取消比较不改变当前文档、分支与筛选状态', () => {
    mountApp();
    const beforeDoc = JSON.stringify(timelineStore.doc);
    const branchBefore = timelineStore.currentBranchId;
    timelineStore.toggleTypeFilter('comment');
    const filterBefore = [...timelineStore.filter.types];

    const ids = Object.keys(timelineStore.doc.events);
    timelineStore.pickCompareEndpoint(ids[0]);
    timelineStore.pickCompareEndpoint(ids[1]);
    expect(timelineStore.comparing).toBe(true);
    timelineStore.cancelCompare();

    expect(timelineStore.comparing).toBe(false);
    expect(JSON.stringify(timelineStore.doc)).toBe(beforeDoc);
    expect(timelineStore.currentBranchId).toBe(branchBefore);
    expect([...timelineStore.filter.types]).toEqual(filterBefore);
  });

  it('比较区间内弱化不可达事件，只保留双向可达节点高亮', async () => {
    const target = mountApp();
    const feature = Object.values(timelineStore.doc.branches).find((b) =>
      b.name.includes('feature')
    )!;
    const release = Object.values(timelineStore.doc.branches).find((b) =>
      b.name.includes('release')
    )!;
    timelineStore.pickCompareEndpoint(feature.headId);
    timelineStore.pickCompareEndpoint(release.headId);
    await settle();

    const dimmed = target.querySelectorAll('.node-slot.dimmed');
    expect(dimmed.length).toBeGreaterThan(0);
    const layout = computeLayout(timelineStore.doc.events, timelineStore.doc.branches);
    const reachable = new Set<string>([
      ...ancestorClosure(timelineStore.doc.events, feature.headId),
      ...ancestorClosure(timelineStore.doc.events, release.headId)
    ]);
    for (const node of dimmed) {
      const slotIndex = [...target.querySelectorAll('.node-slot')].indexOf(node);
      const event = timelineStore.doc.events[layout.nodes[slotIndex].id];
      expect(reachable.has(event.id)).toBe(false);
    }
  });

  it('从旧节点恢复为新分支不覆盖原时间线并保留祖先', () => {
    mountApp();
    const eventsBefore = Object.keys(timelineStore.doc.events).length;
    const branchesBefore = Object.keys(timelineStore.doc.branches).length;
    const oldId = timelineStore.doc.rootId;

    timelineStore.restoreAsBranch(oldId, 'rescue-branch');

    expect(Object.keys(timelineStore.doc.events).length).toBe(eventsBefore + 1);
    expect(Object.keys(timelineStore.doc.branches).length).toBe(branchesBefore + 1);
    const newHead = headOf(timelineStore.doc, timelineStore.currentBranchId);
    expect(newHead.type).toBe('restore');
    expect(newHead.parentIds).toContain(oldId);
    expect(timelineStore.doc.events[oldId]).toBeDefined();
  });

  it('回退事件类型为 revert 而非 edit，且原事件仍存在', () => {
    mountApp();
    const editEvent = Object.values(timelineStore.doc.events).find((e) => e.type === 'edit')!;
    const beforeCount = Object.keys(timelineStore.doc.events).length;
    timelineStore.revert(editEvent.id);
    const head = headOf(timelineStore.doc, timelineStore.currentBranchId);
    expect(head.type).toBe('revert');
    expect(head.revertTargetId).toBe(editEvent.id);
    expect(Object.keys(timelineStore.doc.events).length).toBe(beforeCount + 1);
    expect(timelineStore.doc.events[editEvent.id]).toBeDefined();
  });
});
