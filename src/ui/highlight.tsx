import type { ReactNode } from 'react';
import type { AnchorResolution, Comment } from '../core/types';

interface Span {
  start: number;
  end: number;
  commentIds: string[];
}

/**
 * 依据解析结果构建高亮区间。仅 exact/漂移/重定位状态会在正文高亮；
 * orphan / ambiguous 不产生任何正文标记，防止“看起来挂对了”的假象。
 * 区间按偏移排序并合并重叠，输出顺序完全确定。
 */
export function buildHighlightSpans(
  comments: Comment[],
  resolutions: Map<string, AnchorResolution>,
): Span[] {
  const raw = comments
    .map((comment) => {
      const resolution = resolutions.get(comment.id);
      if (!resolution?.range) return null;
      if (resolution.state === 'orphan' || resolution.state === 'ambiguous') {
        return null;
      }
      return {
        start: resolution.range.start,
        end: resolution.range.end,
        commentId: comment.id,
        state: resolution.state,
      };
    })
    .filter((s): s is NonNullable<typeof s> => s !== null)
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const spans: Span[] = [];
  for (const item of raw) {
    const last = spans[spans.length - 1];
    if (last && item.start < last.end) {
      last.end = Math.max(last.end, item.end);
      if (!last.commentIds.includes(item.commentId)) {
        last.commentIds = [...last.commentIds, item.commentId];
      }
    } else {
      spans.push({ start: item.start, end: item.end, commentIds: [item.commentId] });
    }
  }
  return spans;
}

export function renderHighlighted(
  text: string,
  spans: Span[],
  stateOf: (id: string) => string | undefined,
  activeId: string | null,
  onSelectComment: (id: string) => void,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  let cursor = 0;
  spans.forEach((span, index) => {
    if (span.start > cursor) {
      nodes.push(text.slice(cursor, span.start));
    }
    const primaryId = span.commentIds[0]!;
    nodes.push(
      <mark
        key={`hl-${index}`}
        className="ann"
        data-state={stateOf(primaryId)}
        data-active={activeId === primaryId}
        onClick={() => onSelectComment(primaryId)}
      >
        {text.slice(span.start, span.end)}
      </mark>,
    );
    cursor = span.end;
  });
  if (cursor < text.length) nodes.push(text.slice(cursor));
  nodes.push('\n');
  return nodes;
}
