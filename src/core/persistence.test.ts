import { describe, expect, it } from 'vitest';
import { clearState, loadState, saveState, StatePersister } from './persistence';
import { createSampleDocument } from './sampleDocument';
import { WorkspaceStore } from './store';

describe('IndexedDB 持久化', () => {
  it('保存后可完整载入工作区状态（含草稿、队列、滚动锚点）', async () => {
    const sample = createSampleDocument(2_000, 5);
    const store = new WorkspaceStore();
    store.loadDocument(sample.title, sample.paragraphs, sample.issues);
    store.updateDraft(sample.paragraphs[2].id, sample.paragraphs[2].text + '未保存');
    store.recordScroll(9876, sample.paragraphs[2].id);
    store.nextInQueue();

    await saveState(store.getState());
    const loaded = await loadState();
    expect(loaded).not.toBeNull();
    expect(loaded?.paragraphs).toHaveLength(sample.paragraphs.length);
    expect(loaded?.drafts[sample.paragraphs[2].id].text).toContain('未保存');
    expect(loaded?.scrollAnchor.scrollTop).toBe(9876);
    expect(loaded?.queue).toHaveLength(5);

    const restoredStore = new WorkspaceStore(loaded ?? undefined);
    expect(restoredStore.getState().activeIssueId).toBe(store.getState().activeIssueId);

    await clearState();
    expect(await loadState()).toBeNull();
  });

  it('StatePersister 合并高频调度并 flush 最终状态', async () => {
    const writes: string[] = [];
    const persister = new StatePersister(10, async (state) => {
      writes.push(state.documentTitle);
    });
    const store = new WorkspaceStore();
    store.loadDocument('标题A', [], []);
    persister.schedule(store.getState());
    persister.schedule(store.getState());
    await persister.flush();
    expect(writes).toEqual(['标题A']);
  });
});
