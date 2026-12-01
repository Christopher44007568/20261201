import { useState } from 'react';
import { suggestRelocations } from '../core/anchor';
import type {
  AnchorResolution,
  Comment,
  CommentStatus,
  DocVersion,
} from '../core/types';
import { formatTime, STATE_LABEL, STATUS_LABEL, STATUS_OPTIONS } from './labels';

interface CommentCardProps {
  comment: Comment;
  resolution: AnchorResolution;
  docText: string;
  currentVersion: DocVersion;
  active: boolean;
  onActivate: () => void;
  onChangeBody: (body: string) => void;
  onChangeStatus: (status: CommentStatus) => void;
  onPickCandidate: (range: { start: number; end: number }) => void;
  onStartReanchor: () => void;
}

export function CommentCard(props: CommentCardProps) {
  const {
    comment,
    resolution,
    docText,
    currentVersion,
    active,
    onActivate,
    onChangeBody,
    onChangeStatus,
    onPickCandidate,
    onStartReanchor,
  } = props;
  const [showEvents, setShowEvents] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const needsAttention =
    resolution.state === 'orphan' || resolution.state === 'ambiguous';

  const suggestions = showSuggestions
    ? suggestRelocations(comment.anchor, docText)
    : [];

  return (
    <article
      className={[
        'comment-card',
        active ? 'active' : '',
        resolution.state === 'orphan' ? 'orphan' : '',
        resolution.state === 'ambiguous' ? 'ambiguous' : '',
      ].join(' ')}
      onClick={onActivate}
    >
      <div className="comment-meta">
        <span className="author">{comment.author}</span>
        <span className={`state-tag state-${resolution.state}`}>
          {STATE_LABEL[resolution.state]}
        </span>
        <span className={`status-tag status-${comment.status}`}>
          {STATUS_LABEL[comment.status]}
        </span>
        <span style={{ flex: 1 }} />
        <span>{formatTime(comment.createdAt)}</span>
      </div>

      <div className="quote" title="原始批注引文">
        {comment.anchor.quote}
      </div>

      <div style={{ fontSize: 12, color: 'var(--muted)' }}>
        {resolution.reason}
      </div>

      {resolution.state === 'ambiguous' && (
        <div className="candidate-list">
          {resolution.candidates.map((candidate, idx) => (
            <button
              key={`${candidate.start}-${idx}`}
              className="candidate"
              onClick={(e) => {
                e.stopPropagation();
                onPickCandidate({ start: candidate.start, end: candidate.end });
              }}
            >
              候选 {idx + 1}（第 {candidate.paragraphIndex + 1} 段）：
              {docText.slice(candidate.start, candidate.end)}
            </button>
          ))}
        </div>
      )}

      {resolution.state === 'orphan' && (
        <div className="row">
          <button
            className="btn primary"
            onClick={(e) => {
              e.stopPropagation();
              onStartReanchor();
            }}
          >
            正文划选重定位
          </button>
          <button
            className="btn"
            onClick={(e) => {
              e.stopPropagation();
              setShowSuggestions((v) => !v);
            }}
          >
            {showSuggestions ? '收起相似段落' : '推荐相似段落'}
          </button>
        </div>
      )}

      {showSuggestions && (
        <div className="candidate-list">
          {suggestions.length === 0 && (
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>
              没有足够相似的段落，请使用正文划选。
            </span>
          )}
          {suggestions.map((s) => (
            <button
              key={s.paragraphIndex}
              className="candidate"
              onClick={(e) => {
                e.stopPropagation();
                onPickCandidate({ start: s.range.start, end: s.range.end });
              }}
            >
              第 {s.paragraphIndex + 1} 段 · 相似度 {(s.score * 100).toFixed(0)}%
              <br />
              {s.preview.slice(0, 60)}
              {s.preview.length > 60 ? '…' : ''}
            </button>
          ))}
        </div>
      )}

      <textarea
        className="comment-body"
        value={comment.body}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => onChangeBody(e.target.value)}
      />

      <div className="row">
        <select
          value={comment.status}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => onChangeStatus(e.target.value as CommentStatus)}
        >
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <span style={{ flex: 1 }} />
        <button
          className="btn"
          onClick={(e) => {
            e.stopPropagation();
            setShowEvents((v) => !v);
          }}
        >
          {showEvents ? '收起审计' : `审计 (${comment.events.length})`}
        </button>
      </div>

      {needsAttention && (
        <div style={{ fontSize: 12, color: 'var(--danger)' }}>
          该批注需要人工处理，在队列中优先展示。
        </div>
      )}

      {showEvents && (
        <div className="events">
          {comment.events.map((event, idx) => (
            <div className="event-item" key={idx}>
              <span>{formatTime(event.at)}</span>
              <span className={`state-tag state-${event.state}`}>
                {STATE_LABEL[event.state]}
              </span>
              <span>
                {event.detail}
                {event.range ? ` @${event.range.start}` : ''}
              </span>
            </div>
          ))}
          <div style={{ marginTop: 4 }}>
            当前版本：{currentVersion.label}
          </div>
        </div>
      )}
    </article>
  );
}
