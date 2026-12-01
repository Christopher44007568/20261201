import { useEffect, useMemo, useRef, useState } from 'react';
import { createAnchor, reanchor } from './core/anchor';
import { SAMPLE_DOC, SAMPLE_REVIEWERS } from './core/sample';
import {
  addComment,
  appendVersionIfChanged,
  createVersion,
  loadState,
  reanchorComment,
  recordResolutionEvent,
  resolveAll,
  restoreVersion,
  saveState,
  setCommentStatus,
  updateCommentBody,
} from './core/store';
import { contentHash as hashText } from './core/hash';
import type {
  AnchorResolution,
  PersistedState,
  ResolvedRange,
} from './core/types';
import { EditorPane } from './ui/EditorPane';
import { SidePane } from './ui/SidePane';

function createInitialState(): PersistedState {
  const seed = createVersion(SAMPLE_DOC, '初始稿件', 'seed');
  return {
    schemaVersion: 1,
    versions: [seed],
    comments: [],
    currentReviewer: SAMPLE_REVIEWERS[0]!,
  };
}

export default function App() {
  const [state, setState] = useState<PersistedState>(
    () => loadState() ?? createInitialState(),
  );
  const [composer, setComposer] = useState<{
    start: number;
    end: number;
  } | null>(null);
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null);
  const [reanchoringCommentId, setReanchoringCommentId] = useState<
    string | null
  >(null);
  const [notice, setNotice] = useState<string>('');
  const dirtyTimer = useRef<number | null>(null);
  const [pendingSnapshot, setPendingSnapshot] = useState(false);

  const currentVersion = state.versions[state.versions.length - 1]!;
  const docText = currentVersion.text;
  const latestTextRef = useRef<string>(docText);

  const resolutions = useMemo(
    () => resolveAll(state.comments, docText),
    [state.comments, docText],
  );

  useEffect(() => {
    saveState(state);
  }, [state]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 2600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const authors = useMemo(() => {
    const set = new Set(state.comments.map((c) => c.author));
    for (const name of SAMPLE_REVIEWERS) set.add(name);
    return [...set];
  }, [state.comments]);

  const handleTextChange = (text: string) => {
    latestTextRef.current = text;
    setPendingSnapshot(true);
    if (dirtyTimer.current) window.clearTimeout(dirtyTimer.current);
    dirtyTimer.current = window.setTimeout(() => {
      setState((prev) => {
        const currentText = latestTextRef.current;
        const change = appendVersionIfChanged(
          prev,
          currentText,
          `编辑快照 ${new Date().toLocaleTimeString('zh-CN')}`,
        );
        if (!change) return prev;
        return change.state;
      });
      setPendingSnapshot(false);
    }, 800);

    setState((prev) => {
      const versions = prev.versions;
      const latest = versions[versions.length - 1]!;
      return {
        ...prev,
        versions: [
          ...versions.slice(0, -1),
          {
            ...latest,
            text,
            contentHash: hashText(text),
          },
        ],
      };
    });
  };

  const handleCreateComment = (range: { start: number; end: number }) => {
    setComposer(range);
  };

  const handleSubmitComment = (body: string) => {
    if (!composer) return;
    const anchor = createAnchor({ ...composer, text: docText });
    setState((prev) => {
      const result = addComment(
        prev,
        anchor,
        prev.currentReviewer,
        body,
        currentVersion.id,
      );
      setActiveCommentId(result.comment.id);
      return result.state;
    });
    setComposer(null);
    setNotice('批注已创建，锚点已记录段落哈希与上下文');
  };

  const handlePickCandidate = (
    commentId: string,
    range: { start: number; end: number },
  ) => {
    setState((prev) => {
      const comment = prev.comments.find((c) => c.id === commentId);
      if (!comment) return prev;
      const nextAnchor = reanchor(comment.anchor, docText, range);
      const resolvedRange: ResolvedRange = {
        start: range.start,
        end: range.end,
        paragraphIndex: nextAnchor.paragraphIndex,
      };
      return reanchorComment(
        prev,
        commentId,
        nextAnchor,
        resolvedRange,
        currentVersion.id,
        '用户从候选/相似段落中确认新位置',
      );
    });
    setReanchoringCommentId(null);
    setNotice('已按人工裁决重新定位，漂移过程已写入审计');
  };

  const handleConfirmReanchor = (range: { start: number; end: number }) => {
    if (!reanchoringCommentId) return;
    handlePickCandidate(reanchoringCommentId, range);
  };

  const handleRestore = (versionId: string) => {
    const target = state.versions.find((v) => v.id === versionId);
    if (!target) return;
    setState((prev) => restoreVersion(prev, target).state);
    setComposer(null);
    setReanchoringCommentId(null);
    setNotice(
      `已恢复版本「${target.label}」，批注定位基于纯函数重新计算，结果可重复`,
    );
  };

  const handleSaveSnapshot = () => {
    setState((prev) => {
      const change = appendVersionIfChanged(
        prev,
        docText,
        `手动快照 ${new Date().toLocaleTimeString('zh-CN')}`,
      );
      return change ? change.state : prev;
    });
    setNotice('快照已保存');
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `review-anchor-board-${Date.now()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const driftCount = [...resolutions.values()].filter(
    (r) => r.state === 'orphan' || r.state === 'ambiguous',
  ).length;

  return (
    <div className="app">
      <header className="topbar">
        <h1>审稿批注定位板</h1>
        <span className="badge">纯本地 · 无后端 / 无模型 API / 无云存储</span>
        {pendingSnapshot && (
          <span
            className="badge"
            data-testid="pending-snapshot"
            style={{ background: 'var(--warn-soft)', color: 'var(--warn)' }}
          >
            编辑中…快照待生成
          </span>
        )}
        {driftCount > 0 && (
          <span className="badge" style={{ background: '#fee2e2', color: '#b91c1c' }}>
            {driftCount} 条批注需要人工处理
          </span>
        )}
        <span className="spacer" />
        {notice && <span style={{ color: 'var(--primary)' }}>{notice}</span>}
        <button className="btn" onClick={handleExport}>
          导出数据
        </button>
        <button
          className="btn danger"
          onClick={() => {
            if (window.confirm('确定清空全部本地数据并重置示例？')) {
              localStorage.clear();
              setState(createInitialState());
              setActiveCommentId(null);
              setComposer(null);
            }
          }}
        >
          重置
        </button>
      </header>

      <main className="main">
        <EditorPane
          text={docText}
          comments={state.comments}
          resolutions={resolutions}
          activeCommentId={activeCommentId}
          reanchoringCommentId={reanchoringCommentId}
          onTextChange={handleTextChange}
          onCreateComment={handleCreateComment}
          onSelectComment={setActiveCommentId}
          onConfirmReanchor={handleConfirmReanchor}
          onCancelReanchor={() => setReanchoringCommentId(null)}
        />
        <SidePane
          comments={state.comments}
          resolutions={resolutions}
          docText={docText}
          currentVersion={currentVersion}
          versions={state.versions}
          authors={authors}
          activeCommentId={activeCommentId}
          composer={composer}
          reviewer={state.currentReviewer}
          onReviewerChange={(name) =>
            setState((prev) => ({ ...prev, currentReviewer: name }))
          }
          onActivate={setActiveCommentId}
          onChangeBody={(id, body) =>
            setState((prev) => updateCommentBody(prev, id, body))
          }
          onChangeStatus={(id, status) =>
            setState((prev) => setCommentStatus(prev, id, status))
          }
          onPickCandidate={handlePickCandidate}
          onStartReanchor={(id) => {
            setReanchoringCommentId(id);
            setActiveCommentId(id);
          }}
          onSubmitComment={handleSubmitComment}
          onCancelComposer={() => setComposer(null)}
          onRestoreVersion={handleRestore}
          onSaveSnapshot={handleSaveSnapshot}
        />
      </main>

      <DriftAudit
        state={state}
        resolutions={resolutions}
        onRecord={setState}
      />
    </div>
  );
}

/**
 * 每次渲染把当前版本上的解析结果追加为审计事件（去重逻辑在 store 内），
 * 保证漂移发生后审计链自动留痕，且同一版本重复进入不产生噪声。
 */
function DriftAudit({
  state,
  resolutions,
  onRecord,
}: {
  state: PersistedState;
  resolutions: Map<string, AnchorResolution>;
  onRecord: React.Dispatch<React.SetStateAction<PersistedState>>;
}) {
  const versionId = state.versions[state.versions.length - 1]!.id;
  const recorded = useRef<string>('');
  useEffect(() => {
    const signature = `${versionId}:${JSON.stringify(
      [...resolutions].map(([id, r]) => [id, r.state, r.range?.start]),
    )}`;
    if (recorded.current === signature) return;
    recorded.current = signature;
    onRecord((prev) => {
      let next = prev;
      for (const [id, resolution] of resolutions.entries()) {
        next = recordResolutionEvent(next, id, resolution, versionId);
      }
      return next;
    });
  }, [resolutions, versionId, state, onRecord]);
  return null;
}
