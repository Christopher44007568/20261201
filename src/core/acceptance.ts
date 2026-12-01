import type { WorkspaceStore } from './store';
import type { WorkspaceState } from './types';

export interface AcceptanceProgress {
  round: number;
  total: number;
  issueId: string;
}

export interface AcceptanceResult {
  ok: boolean;
  rounds: number;
  failures: string[];
  startedAt: number;
  finishedAt: number;
  durationMs: number;
}

export interface PersistenceMarker {
  kind: 'acceptance-marker';
  phase: 1 | 2;
  startedAt: number;
  rounds: number;
  draftParagraphId: string;
  expectedProcessedCount: number;
  expectedQueueLength: number;
  expectedScrollTop: number;
  expectedParagraphId: string | null;
}

export const MARKER_KEY = 'acceptance-marker';

function assert(condition: boolean, message: string, failures: string[]): void {
  if (!condition) failures.push(message);
}

/** 阶段一：连续处理 50 个问题，期间保留一个未保存草稿 */
export async function runFiftyIssueCycle(
  store: WorkspaceStore,
  onProgress?: (progress: AcceptanceProgress) => void,
  captureScroll?: () => number
): Promise<{ marker: PersistenceMarker; result: AcceptanceResult }> {
  const startedAt = Date.now();
  const failures: string[] = [];
  const initial = store.getState();
  const initialChars = initial.paragraphs.reduce((sum, paragraph) => sum + paragraph.text.length, 0);
  const total = initial.queue.length;
  assert(total >= 50, `队列应至少包含 50 个问题，实际 ${total}`, failures);
  assert(initialChars >= 100_000, `文档应不少于 10 万字，实际 ${initialChars}`, failures);

  const draftParagraphId = initial.paragraphs[0].id;
  const draftText = `${initial.paragraphs[0].text}【验收用未保存修改 ${startedAt}】`;
  store.updateDraft(draftParagraphId, draftText);

  const seen = new Set<string>();
  for (let round = 0; round < 50; round += 1) {
    const issueId = store.nextInQueue();
    assert(Boolean(issueId), `第 ${round + 1} 轮未取得问题`, failures);
    if (!issueId) break;
    seen.add(issueId);
    onProgress?.({ round: round + 1, total: 50, issueId });
    const issue = store.getState().issues.find((item) => item.id === issueId);
    assert(Boolean(issue), `问题 ${issueId} 不存在`, failures);
    if (!issue) continue;
    if (issue.type === 'suggestion') {
      assert(store.adoptSuggestion(issueId), `采纳建议失败：${issueId}`, failures);
    } else {
      store.setIssueStatus(issueId, 'resolved');
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  const finalState = store.getState();
  const capturedScrollTop = captureScroll ? captureScroll() : finalState.scrollAnchor.scrollTop;
  assert(seen.size === 50, `应处理 50 个不同问题，实际 ${seen.size}`, failures);
  assert(finalState.processedCount >= 50, `已处理计数应为 50，实际 ${finalState.processedCount}`, failures);
  assert(
    finalState.drafts[draftParagraphId]?.text === draftText,
    '贯穿流程的未保存草稿丢失或被改动',
    failures
  );
  assert(finalState.returnStack.length >= 50, '返回栈应记录 50 次跳转快照', failures);

  const finishedAt = Date.now();
  const marker: PersistenceMarker = {
    kind: 'acceptance-marker',
    phase: 1,
    startedAt,
    rounds: 50,
    draftParagraphId,
    expectedProcessedCount: finalState.processedCount,
    expectedQueueLength: finalState.queue.length,
    expectedScrollTop: capturedScrollTop,
    expectedParagraphId: finalState.activeParagraphId
  };

  return {
    marker,
    result: {
      ok: failures.length === 0,
      rounds: 50,
      failures,
      startedAt,
      finishedAt,
      durationMs: finishedAt - startedAt
    }
  };
}

/** 阶段二：从 IndexedDB 恢复后逐项核对持久化准确性 */
export function verifyRestoredState(state: WorkspaceState, marker: PersistenceMarker): AcceptanceResult {
  const startedAt = Date.now();
  const failures: string[] = [];
  const charCount = state.paragraphs.reduce((sum, paragraph) => sum + paragraph.text.length, 0);
  assert(charCount >= 100_000, `恢复后文档字数不足 10 万，实际 ${charCount}`, failures);
  assert(
    state.processedCount === marker.expectedProcessedCount,
    `已处理计数恢复错误：期望 ${marker.expectedProcessedCount}，实际 ${state.processedCount}`,
    failures
  );
  assert(
    state.queue.length === marker.expectedQueueLength,
    `队列长度恢复错误：期望 ${marker.expectedQueueLength}，实际 ${state.queue.length}`,
    failures
  );
  assert(
    state.drafts[marker.draftParagraphId]?.text.includes('验收用未保存修改'),
    '未保存草稿未能从 IndexedDB 恢复',
    failures
  );
  const scrollMatches =
    Math.abs(state.scrollAnchor.scrollTop - marker.expectedScrollTop) <= 8 ||
    (marker.expectedScrollTop === 0 && state.activeParagraphId === marker.expectedParagraphId);
  assert(
    scrollMatches,
    `滚动位置恢复错误：期望 ${marker.expectedScrollTop}，实际 ${state.scrollAnchor.scrollTop}`,
    failures
  );
  assert(
    state.activeParagraphId === marker.expectedParagraphId,
    '当前段落选择恢复错误',
    failures
  );
  const resolved = state.issues.filter((issue) => issue.status === 'resolved');
  assert(resolved.length >= 50, `已处理问题数应至少 50，实际 ${resolved.length}`, failures);

  const finishedAt = Date.now();
  return {
    ok: failures.length === 0,
    rounds: marker.rounds,
    failures,
    startedAt,
    finishedAt,
    durationMs: finishedAt - startedAt
  };
}
