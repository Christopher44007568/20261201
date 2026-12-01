import { useRef } from 'react';
import type { DocDocument, TextAnchor } from '../lib/types';
import { buildParagraphOffsets } from '../lib/textUtils';

interface DocumentViewProps {
  doc: DocDocument;
  /** 需要高亮的锚点（建议或已迁移） */
  highlightAnchor: TextAnchor | null;
  /** 是否允许用户在文档中手动框选目标 */
  selectionEnabled: boolean;
  onSelect: (anchor: TextAnchor) => void;
}

/**
 * 渲染文档段落，并把字符级锚点渲染为高亮 mark。
 * 手动框选基于 window.getSelection 与 data-offset 属性换算全局偏移。
 */
export function DocumentView({
  doc,
  highlightAnchor,
  selectionEnabled,
  onSelect,
}: DocumentViewProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const offsets = buildParagraphOffsets(doc);

  const handleMouseUp = () => {
    if (!selectionEnabled) return;
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
      return;
    }
    const range = selection.getRangeAt(0);
    const startNode = range.startContainer.parentElement?.closest(
      '[data-paragraph-id]',
    );
    const endNode = range.endContainer.parentElement?.closest(
      '[data-paragraph-id]',
    );
    if (!startNode || !endNode || startNode !== endNode) {
      selection.removeAllRanges();
      return;
    }
    const paragraphId = startNode.getAttribute('data-paragraph-id')!;
    const paragraphOffset = offsets.find(
      (item) => item.paragraph.id === paragraphId,
    );
    if (!paragraphOffset) return;

    const start = readOffset(range.startContainer, range.startOffset);
    const end = readOffset(range.endContainer, range.endOffset);
    if (start === null || end === null || end <= start) return;

    onSelect({
      start: paragraphOffset.start + start,
      end: paragraphOffset.start + end,
      paragraphId,
      startInParagraph: start,
      endInParagraph: end,
    });
    selection.removeAllRanges();
  };

  return (
    <div
      ref={rootRef}
      className="doc-view"
      onMouseUp={handleMouseUp}
      data-selection-enabled={selectionEnabled}
    >
      {doc.paragraphs.map((paragraph) => (
        <p
          key={paragraph.id}
          className="doc-paragraph"
          data-paragraph-id={paragraph.id}
        >
          {renderParagraph(paragraph.id, paragraph.text, highlightAnchor, offsets)}
        </p>
      ))}
    </div>
  );
}

function readOffset(
  node: Node,
  offset: number,
): number | null {
  if (node.nodeType !== Node.TEXT_NODE) return null;
  const parent = node.parentElement?.closest('[data-paragraph-id]');
  if (!parent) return null;
  return measureOffset(parent, node, offset);
}

/** 利用 Range 测量文本节点在段落内的字符偏移 */
function measureOffset(
  paragraphElement: Element,
  node: Node,
  extra: number,
): number {
  const range = document.createRange();
  range.setStart(paragraphElement, 0);
  range.setEnd(node, extra);
  return range.toString().length;
}

function renderParagraph(
  paragraphId: string,
  text: string,
  highlightAnchor: TextAnchor | null,
  offsets: ReturnType<typeof buildParagraphOffsets>,
) {
  const paragraphOffset = offsets.find(
    (item) => item.paragraph.id === paragraphId,
  )!;
  const localStart = highlightAnchor
    ? highlightAnchor.start - paragraphOffset.start
    : -1;
  const localEnd = highlightAnchor
    ? highlightAnchor.end - paragraphOffset.start
    : -1;
  const within =
    highlightAnchor && highlightAnchor.paragraphId === paragraphId;

  if (!within) return text;
  return (
    <>
      {text.slice(0, localStart)}
      <mark className="doc-highlight">{text.slice(localStart, localEnd)}</mark>
      {text.slice(localEnd)}
    </>
  );
}
