import { useEffect, useMemo, useRef, useState } from 'react';
import type { AnchorResolution, Comment } from '../core/types';
import { buildHighlightSpans, renderHighlighted } from './highlight';

interface SelectionInfo {
  start: number;
  end: number;
  top: number;
  left: number;
}

interface EditorPaneProps {
  text: string;
  comments: Comment[];
  resolutions: Map<string, AnchorResolution>;
  activeCommentId: string | null;
  reanchoringCommentId: string | null;
  onTextChange: (text: string) => void;
  onCreateComment: (range: { start: number; end: number }) => void;
  onSelectComment: (id: string) => void;
  onConfirmReanchor: (range: { start: number; end: number }) => void;
  onCancelReanchor: () => void;
}

export function EditorPane(props: EditorPaneProps) {
  const {
    text,
    comments,
    resolutions,
    activeCommentId,
    reanchoringCommentId,
    onTextChange,
    onCreateComment,
    onSelectComment,
    onConfirmReanchor,
    onCancelReanchor,
  } = props;

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [selection, setSelection] = useState<SelectionInfo | null>(null);

  const spans = useMemo(
    () => buildHighlightSpans(comments, resolutions),
    [comments, resolutions],
  );

  const highlighted = useMemo(
    () =>
      renderHighlighted(
        text,
        spans,
        (id) => resolutions.get(id)?.state,
        activeCommentId,
        onSelectComment,
      ),
    [text, spans, resolutions, activeCommentId, onSelectComment],
  );

  const readSelection = (): SelectionInfo | null => {
    const ta = textareaRef.current;
    if (!ta || ta.selectionStart === ta.selectionEnd) return null;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const rect = ta.getBoundingClientRect();
    const coords = getCaretCoordinates(ta, start);
    const scroller = scrollRef.current;
    return {
      start,
      end,
      top:
        coords.top -
        (scroller?.scrollTop ?? 0) +
        24,
      left: Math.max(
        8,
        Math.min(coords.left, (scroller?.clientWidth ?? rect.width) - 170),
      ),
    };
  };

  const refreshSelection = () => {
    if (reanchoringCommentId) return;
    setSelection(readSelection());
  };

  const handleBlur = () => {
    window.setTimeout(() => {
      const ta = textareaRef.current;
      if (!ta || ta.selectionStart === ta.selectionEnd) {
        setSelection(null);
      }
    }, 150);
  };

  const scrollToRange = (start: number) => {
    const ta = textareaRef.current;
    const scroller = scrollRef.current;
    if (!ta || !scroller) return;
    const coords = getCaretCoordinates(ta, start);
    scroller.scrollTo({
      top: Math.max(0, coords.top - 120),
      behavior: 'smooth',
    });
  };

  useEffect(() => {
    if (activeCommentId) {
      const range = resolutions.get(activeCommentId)?.range;
      if (range) scrollToRange(range.start);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCommentId]);

  const reanchoringComment = reanchoringCommentId
    ? comments.find((c) => c.id === reanchoringCommentId) ?? null
    : null;

  return (
    <section className="pane">
      <div className="pane-header">
        <h2>稿件正文</h2>
        <span className="badge">本地编辑 · 自动重算锚点</span>
      </div>
      {reanchoringComment && (
        <div className="reanchor-banner">
          <span>
            正在为失效批注「{reanchoringComment.anchor.quote.slice(0, 18)}
            {reanchoringComment.anchor.quote.length > 18 ? '…' : ''}」重新定位：
            请在正文中划选新的文本
          </span>
          <button
            className="btn primary"
            onClick={() => {
              const info = readSelection();
              if (info) onConfirmReanchor({ start: info.start, end: info.end });
            }}
          >
            确认选区
          </button>
          <button className="btn" onClick={onCancelReanchor}>
            取消
          </button>
        </div>
      )}
      <div className="editor-scroll" ref={scrollRef}>
        {selection && !reanchoringCommentId && (
          <div
            className="selection-toolbar"
            style={{ top: selection.top, left: selection.left }}
          >
            <span>{selection.end - selection.start} 字</span>
            <button
              onClick={() => {
                onCreateComment({ start: selection.start, end: selection.end });
                setSelection(null);
              }}
            >
              新建批注
            </button>
          </div>
        )}
        <pre id="doc-highlight" className="editor-layer" aria-hidden>
          {highlighted}
        </pre>
        <textarea
          id="doc-textarea"
          ref={textareaRef}
          className="editor-layer"
          value={text}
          onChange={(e) => {
            onTextChange(e.target.value);
            setSelection(null);
          }}
          onMouseUp={refreshSelection}
          onKeyUp={refreshSelection}
          onSelect={refreshSelection}
          onBlur={handleBlur}
          spellCheck={false}
        />
      </div>
    </section>
  );
}

/**
 * 镜像 textarea 光标坐标计算（div 镜像法），无第三方依赖。
 */
function getCaretCoordinates(
  ta: HTMLTextAreaElement,
  position: number,
): { top: number; left: number } {
  const mirror = document.createElement('div');
  const style = window.getComputedStyle(ta);
  const props = [
    'boxSizing',
    'width',
    'paddingTop',
    'paddingRight',
    'paddingBottom',
    'paddingLeft',
    'borderTopWidth',
    'borderRightWidth',
    'borderBottomWidth',
    'borderLeftWidth',
    'fontFamily',
    'fontSize',
    'fontWeight',
    'lineHeight',
    'letterSpacing',
    'whiteSpace',
    'wordBreak',
  ] as const;
  for (const prop of props) mirror.style.setProperty(prop, style.getPropertyValue(prop));
  mirror.style.position = 'absolute';
  mirror.style.visibility = 'hidden';
  mirror.style.whiteSpace = 'pre-wrap';
  mirror.style.wordBreak = 'break-word';
  mirror.style.width = `${ta.clientWidth}px`;
  mirror.textContent = ta.value.slice(0, position);
  const span = document.createElement('span');
  span.textContent = ta.value.slice(position) || '.';
  mirror.appendChild(span);
  document.body.appendChild(mirror);
  const result = {
    top: span.offsetTop - ta.scrollTop,
    left: span.offsetLeft - ta.scrollLeft,
  };
  document.body.removeChild(mirror);
  return result;
}
