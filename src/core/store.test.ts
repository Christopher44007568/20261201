import { describe, expect, it } from 'vitest';
import { WorkspaceStore } from './store';
import { createSampleDocument } from './sampleDocument';
import { createEmptyState, type IssueType, type Paragraph, type ReviewIssue } from './types';

function makeParagraphs(count: number): Paragraph[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `p_${index}`,
    text: `段落 ${index}：这是一段用于测试的正文内容。`,
    version: 1
  }));
}

function makeIssue(
  id: string,
  paragraphId: string,
  type: IssueType = 'edit',
  proposedText: string | null = null
): ReviewIssue {
  return {
    id,
    type,
    paragraphId,
    selection: { start: 0, end: 2 },
    title: id,
    body: '说明',
    proposedText,
    status: 'open',
    createdAt: 0,
    resolvedAt: null,
    resolvedParagraphVersion: null
  };
}

describe('WorkspaceStore 队列与跳转', () => {
  it('加载文档后按未处理问题建立队列', () => {
    const store = new WorkspaceStore();
    const paragraphs = makeParagraphs(3);
    const issues = [makeIssue('a', 'p_0'), makeIssue('b', 'p_1'), makeIssue('c', 'p_2')];
    store.loadDocument('稿', paragraphs, issues);
    expect(store.getState().queue).toEqual(['a', 'b', 'c']);

    const first = store.nextInQueue();
    expect(first).toBe('a');
    expect(store.getState().activeIssueId).toBe('a');
    expect(store.getState().activeParagraphId).toBe('p_0');

    const second = store.nextInQueue();
    expect(second).toBe('b');
    expect(store.getState().returnStack).toHaveLength(2);
  });

  it('返回原位时恢复段落、选区与滚动位置', () => {
    const store = new WorkspaceStore();
    store.loadDocument('稿', makeParagraphs(4), [
      makeIssue('a', 'p_0'),
      makeIssue('b', 'p_3')
    ]);
    store.setActiveParagraph('p_2', { start: 5, end: 8 });
    store.recordScroll(1234, 'p_2');

    store.jumpToIssue('a');
    expect(store.getState().activeParagraphId).toBe('p_0');

    const snapshot = store.returnToPrevious();
    expect(snapshot?.scrollTop).toBe(1234);
    const state = store.getState();
    expect(state.activeParagraphId).toBe('p_2');
    expect(state.activeSelection).toEqual({ start: 5, end: 8 });
    expect(state.scrollAnchor.scrollTop).toBe(1234);
    expect(state.returnStack).toHaveLength(0);
  });

  it('跳转与处理过程中未保存草稿完整保留', () => {
    const store = new WorkspaceStore();
    store.loadDocument('稿', makeParagraphs(3), [makeIssue('a', 'p_0'), makeIssue('b', 'p_2')]);
    store.setActiveParagraph('p_1');
    store.updateDraft('p_1', '段落 1：这是一段用于测试的正文内容。（未保存的修改）');
    expect(store.hasUnsavedChanges()).toBe(true);
    store.nextInQueue();
    store.nextInQueue();
    store.returnToPrevious();
    store.returnToPrevious();

    const draft = store.getState().drafts['p_1'];
    expect(draft.text).toContain('未保存的修改');
    expect(store.hasUnsavedChanges()).toBe(true);

    expect(store.saveDraft('p_1')).toBe(true);
    expect(store.hasUnsavedChanges()).toBe(false);
    expect(store.getState().paragraphs[1].version).toBe(2);
  });

  it('标记处理时更新计数并从队列移除，可重新打开', () => {
    const store = new WorkspaceStore();
    store.loadDocument('稿', makeParagraphs(2), [makeIssue('a', 'p_0'), makeIssue('b', 'p_1')]);
    store.setIssueStatus('a', 'resolved');
    let state = store.getState();
    expect(state.processedCount).toBe(1);
    expect(state.queue).toEqual(['b']);
    expect(state.issues.find((issue) => issue.id === 'a')?.resolvedParagraphVersion).toBe(1);

    store.setIssueStatus('a', 'open');
    state = store.getState();
    expect(state.processedCount).toBe(0);
    expect(state.queue).toContain('a');
  });

  it('采纳修订建议时替换选区文本、保存并计数', () => {
    const store = new WorkspaceStore();
    store.loadDocument('稿', makeParagraphs(1), [
      makeIssue('s1', 'p_0', 'suggestion', '正确')
    ]);
    const ok = store.adoptSuggestion('s1');
    expect(ok).toBe(true);
    const state = store.getState();
    expect(state.paragraphs[0].text.startsWith('正确')).toBe(true);
    expect(state.paragraphs[0].version).toBe(2);
    expect(state.processedCount).toBe(1);
    expect(state.queue).toHaveLength(0);
    expect(state.drafts).toEqual({});
  });

  it('撤销可以回滚最近一次变更', () => {
    const store = new WorkspaceStore(createEmptyState());
    store.loadDocument('稿', makeParagraphs(1), [makeIssue('a', 'p_0')]);
    store.setIssueStatus('a', 'resolved');
    expect(store.getState().processedCount).toBe(1);
    expect(store.undo()).toBe(true);
    expect(store.getState().processedCount).toBe(0);
  });
});

describe('10 万字 / 50 问题验收场景', () => {
  it('连续处理 50 个问题后计数、队列与草稿均准确', () => {
    const sample = createSampleDocument(100_000, 50);
    expect(sample.charCount).toBeGreaterThanOrEqual(100_000);
    expect(sample.issues).toHaveLength(50);
    const types = new Set(sample.issues.map((issue) => issue.type));
    expect(types).toEqual(new Set<IssueType>(['edit', 'comment', 'suggestion']));

    const store = new WorkspaceStore();
    store.loadDocument(sample.title, sample.paragraphs, sample.issues);
    expect(store.getState().queue).toHaveLength(50);

    const draftParagraphId = sample.paragraphs[0].id;
    store.updateDraft(draftParagraphId, sample.paragraphs[0].text + '【贯穿始终的未保存修改】');

    const seen: string[] = [];
    for (let round = 0; round < 50; round += 1) {
      const issueId = store.nextInQueue();
      expect(issueId).toBeTruthy();
      seen.push(issueId as string);
      const issue = store.getState().issues.find((item) => item.id === issueId);
      expect(issue).toBeTruthy();
      if (issue?.type === 'suggestion') {
        expect(store.adoptSuggestion(issue.id)).toBe(true);
      } else {
        store.setIssueStatus(issue!.id, 'resolved');
      }
    }

    expect(new Set(seen).size).toBe(50);
    const state = store.getState();
    expect(state.processedCount).toBe(50);
    expect(state.queue).toHaveLength(0);
    expect(state.issues.every((issue) => issue.status === 'resolved')).toBe(true);
    expect(state.drafts[draftParagraphId].text).toContain('贯穿始终的未保存修改');
    expect(state.returnStack).toHaveLength(50);

    const lastSnapshot = state.returnStack[state.returnStack.length - 1];
    const restored = store.returnToPrevious();
    expect(restored?.id).toBe(lastSnapshot.id);
  });
});
