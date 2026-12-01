import { describe, expect, it } from 'vitest';
import { runFiftyIssueCycle, verifyRestoredState } from './acceptance';
import { createSampleDocument } from './sampleDocument';
import { WorkspaceStore } from './store';
import { createEmptyState } from './types';

describe('验收流程模块', () => {
  it('50 题循环输出可用于刷新校验的标记', async () => {
    const sample = createSampleDocument(100_000, 50);
    const store = new WorkspaceStore();
    store.loadDocument(sample.title, sample.paragraphs, sample.issues);

    const { marker, result } = await runFiftyIssueCycle(store);
    expect(result.ok).toBe(true);
    expect(marker.rounds).toBe(50);

    const restored = new WorkspaceStore();
    restored.hydrate(structuredClone(store.getState()));
    const verifyResult = verifyRestoredState(restored.getState(), marker);
    expect(verifyResult.ok).toBe(true);
    expect(verifyResult.failures).toEqual([]);
  });

  it('恢复数据被破坏时返回明确失败项', () => {
    const sample = createSampleDocument(2_000, 5);
    const store = new WorkspaceStore();
    store.loadDocument(sample.title, sample.paragraphs, sample.issues);
    const state = store.getState();
    const verifyResult = verifyRestoredState(state, {
      kind: 'acceptance-marker',
      phase: 1,
      startedAt: 0,
      rounds: 50,
      draftParagraphId: sample.paragraphs[0].id,
      expectedProcessedCount: 50,
      expectedQueueLength: 0,
      expectedScrollTop: 999,
      expectedParagraphId: 'p_9999'
    });
    expect(verifyResult.ok).toBe(false);
    expect(verifyResult.failures.length).toBeGreaterThan(2);
  });

  it('空状态下也可安全构造 store', () => {
    const store = new WorkspaceStore(createEmptyState());
    expect(store.nextInQueue()).toBeNull();
    expect(store.returnToPrevious()).toBeNull();
  });
});
