import { useMemo, useState } from 'react';
import type {
  AnchorResolution,
  Comment,
  CommentStatus,
  DocVersion,
} from '../core/types';
import { buildQueue, filterComments } from '../core/store';
import { formatTime, STATUS_LABEL } from './labels';
import { CommentCard } from './CommentCard';

interface SidePaneProps {
  comments: Comment[];
  resolutions: Map<string, AnchorResolution>;
  docText: string;
  currentVersion: DocVersion;
  versions: DocVersion[];
  authors: string[];
  activeCommentId: string | null;
  composer: { start: number; end: number } | null;
  reviewer: string;
  onReviewerChange: (name: string) => void;
  onActivate: (id: string) => void;
  onChangeBody: (id: string, body: string) => void;
  onChangeStatus: (id: string, status: CommentStatus) => void;
  onPickCandidate: (
    id: string,
    range: { start: number; end: number },
  ) => void;
  onStartReanchor: (id: string) => void;
  onSubmitComment: (body: string) => void;
  onCancelComposer: () => void;
  onRestoreVersion: (id: string) => void;
  onSaveSnapshot: () => void;
}

type SideTab = 'queue' | 'versions';

export function SidePane(props: SidePaneProps) {
  const [tab, setTab] = useState<SideTab>('queue');
  const [authorFilter, setAuthorFilter] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<CommentStatus[]>([]);
  const [draft, setDraft] = useState('');

  const filtered = useMemo(
    () =>
      filterComments(props.comments, {
        authors: authorFilter,
        statuses: statusFilter,
      }),
    [props.comments, authorFilter, statusFilter],
  );

  const queue = useMemo(
    () => buildQueue(filtered, props.resolutions),
    [filtered, props.resolutions],
  );

  const counts = useMemo(() => {
    let orphan = 0;
    let ambiguous = 0;
    let open = 0;
    for (const comment of props.comments) {
      const state = props.resolutions.get(comment.id)?.state;
      if (state === 'orphan') orphan += 1;
      if (state === 'ambiguous') ambiguous += 1;
      if (comment.status === 'open') open += 1;
    }
    return { orphan, ambiguous, open };
  }, [props.comments, props.resolutions]);

  const toggle = <T,>(list: T[], value: T): T[] =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  return (
    <section className="pane">
      <div className="tabs">
        <button
          className={`tab ${tab === 'queue' ? 'on' : ''}`}
          onClick={() => setTab('queue')}
        >
          批注队列 ({props.comments.length})
        </button>
        <button
          className={`tab ${tab === 'versions' ? 'on' : ''}`}
          onClick={() => setTab('versions')}
        >
          版本历史 ({props.versions.length})
        </button>
      </div>

      {tab === 'queue' && (
        <>
          <div className="pane-header">
            <label>
              当前审阅人：
              <select
                value={props.reviewer}
                onChange={(e) => props.onReviewerChange(e.target.value)}
              >
                {props.authors.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <span className="badge">失效 {counts.orphan}</span>
            <span className="badge">歧义 {counts.ambiguous}</span>
            <span className="badge">待处理 {counts.open}</span>
          </div>

          <div className="filters">
            {props.authors.map((name) => (
              <button
                key={name}
                className={`chip ${authorFilter.includes(name) ? 'on' : ''}`}
                onClick={() => setAuthorFilter(toggle(authorFilter, name))}
              >
                {name}
              </button>
            ))}
            <span style={{ width: 8 }} />
            {(['open', 'in-progress', 'resolved', 'rejected'] as const).map(
              (status) => (
                <button
                  key={status}
                  className={`chip ${statusFilter.includes(status) ? 'on' : ''}`}
                  onClick={() =>
                    setStatusFilter(toggle(statusFilter, status))
                  }
                >
                  {STATUS_LABEL[status]}
                </button>
              ),
            )}
          </div>

          <div className="queue">
            {props.composer && (
              <article className="comment-card active">
                <div className="comment-meta">
                  <span className="author">{props.reviewer}</span>
                  <span className="state-tag state-exact">新建批注</span>
                </div>
                <div className="quote">
                  {props.docText.slice(props.composer.start, props.composer.end)}
                </div>
                <textarea
                  className="comment-body"
                  placeholder="输入批注内容…"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  autoFocus
                />
                <div className="row">
                  <button
                    className="btn primary"
                    disabled={draft.trim().length === 0}
                    onClick={() => {
                      props.onSubmitComment(draft.trim());
                      setDraft('');
                    }}
                  >
                    提交批注
                  </button>
                  <button
                    className="btn"
                    onClick={() => {
                      props.onCancelComposer();
                      setDraft('');
                    }}
                  >
                    取消
                  </button>
                </div>
              </article>
            )}

            {queue.length === 0 && (
              <div className="empty">
                当前筛选条件下没有批注。
                <br />
                在左侧正文划选文本即可创建。
              </div>
            )}

            {queue.map((comment) => (
              <CommentCard
                key={comment.id}
                comment={comment}
                resolution={props.resolutions.get(comment.id)!}
                docText={props.docText}
                currentVersion={props.currentVersion}
                active={props.activeCommentId === comment.id}
                onActivate={() => props.onActivate(comment.id)}
                onChangeBody={(body) => props.onChangeBody(comment.id, body)}
                onChangeStatus={(status) =>
                  props.onChangeStatus(comment.id, status)
                }
                onPickCandidate={(range) =>
                  props.onPickCandidate(comment.id, range)
                }
                onStartReanchor={() => props.onStartReanchor(comment.id)}
              />
            ))}
          </div>
        </>
      )}

      {tab === 'versions' && (
        <>
          <div className="pane-header">
            <h2>版本历史（本地快照）</h2>
            <span style={{ flex: 1 }} />
            <button className="btn primary" onClick={props.onSaveSnapshot}>
              保存当前为快照
            </button>
          </div>
          <div className="versions">
            {[...props.versions].reverse().map((version) => (
              <div
                key={version.id}
                className={`version-item ${
                  version.id === props.currentVersion.id ? 'current' : ''
                }`}
              >
                <div className="version-meta">
                  <strong>{version.label}</strong>
                  <br />
                  {formatTime(version.createdAt)} · {version.reason} ·{' '}
                  {version.text.length} 字 · {version.contentHash}
                  {version.restoredFromId && (
                    <>
                      <br />
                      恢复来源：{version.restoredFromId}
                    </>
                  )}
                </div>
                {version.id !== props.currentVersion.id && (
                  <button
                    className="btn"
                    onClick={() => props.onRestoreVersion(version.id)}
                  >
                    恢复此版本
                  </button>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
