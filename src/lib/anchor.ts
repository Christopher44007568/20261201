import type { DocDocument, TextAnchor } from './types';
import { buildParagraphOffsets, getFullText } from './textUtils';

export interface AnchorInput {
  start: number;
  end: number;
}

/**
 * 依据全文偏移构造完整锚点，并回填段落内偏移。
 * 偏移越界或起止非法时返回 null。
 */
export function createAnchor(
  doc: DocDocument,
  input: AnchorInput,
): TextAnchor | null {
  if (!Number.isInteger(input.start) || !Number.isInteger(input.end)) return null;
  if (input.start < 0 || input.end <= input.start) return null;
  const fullText = getFullText(doc);
  if (input.end > fullText.length) return null;

  const offsets = buildParagraphOffsets(doc);
  const startOffset = offsets.find(
    (item) => input.start >= item.start && input.start < item.end,
  );
  const endOffset = offsets.find(
    (item) => input.end > item.start && input.end <= item.end,
  );
  if (!startOffset || !endOffset) return null;
  if (startOffset.paragraph.id !== endOffset.paragraph.id) return null;

  return {
    start: input.start,
    end: input.end,
    paragraphId: startOffset.paragraph.id,
    startInParagraph: input.start - startOffset.start,
    endInParagraph: input.end - startOffset.start,
  };
}

/** 读取锚点覆盖的文本 */
export function readAnchorText(doc: DocDocument, anchor: TextAnchor): string {
  return getFullText(doc).slice(anchor.start, anchor.end);
}

/** 校验锚点在目标文档中仍然有效（区间合法且段落存在） */
export function isAnchorValid(doc: DocDocument, anchor: TextAnchor): boolean {
  const recreated = createAnchor(doc, { start: anchor.start, end: anchor.end });
  if (!recreated) return false;
  return recreated.paragraphId === anchor.paragraphId;
}
