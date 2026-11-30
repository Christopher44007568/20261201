import type { Paragraph, Side } from '../types';

let counter = 0;

export function makeId(prefix: string): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}_${counter}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

/**
 * Split raw contract text into paragraphs.
 * Double line breaks always split; single line breaks also split when the new
 * line starts with a numbering marker (e.g. "1.", "1.2", "（一）", "Article 3").
 */
export function splitParagraphs(raw: string): string[] {
  const normalized = raw.replace(/\r\n?/g, '\n').replace(/ /g, ' ');
  const blocks: string[] = [];
  let buffer = '';

  const push = (value: string) => {
    const text = value.replace(/[ \t]+/g, ' ').trim();
    if (text) blocks.push(text);
  };

  for (const line of normalized.split('\n')) {
    if (!line.trim()) {
      push(buffer);
      buffer = '';
    } else if (buffer && STARTS_NUMBERING.test(line.trim())) {
      push(buffer);
      buffer = line;
    } else {
      buffer = buffer ? `${buffer} ${line.trim()}` : line;
    }
  }
  push(buffer);
  return blocks;
}

const STARTS_NUMBERING =
  /^((第[一二三四五六七八九十百零\d]+[条章节款项部分])|([（(]?[一二三四五六七八九十]+[)）.、])|(\d+(\.\d+)*[).、]?\s)|([A-Za-z]\.\s)|(Article|Section|Clause|Annex|Schedule)\s)/i;

export function buildParagraphs(raw: string, side: Side): Paragraph[] {
  return splitParagraphs(raw).map((text, index) => ({
    id: makeId(side),
    side,
    order: index,
    text,
  }));
}
