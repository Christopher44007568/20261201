import type { DocVersion, Footnote, Page, PlacedBlock } from '../data/types.js';

/** 每页可容纳的估算行数 */
export const PAGE_LINE_CAPACITY = 12;
/** 一级节标题占用的行数 */
const SECTION_HEADING_LINES = 2;

export interface Pagination {
  pages: Page[];
  pageOfBlock: Map<string, number>;
}

/**
 * 将文档排版为页：每个一级节另起一页，块按估算行数填充，超出容量则换页。
 */
export function paginate(doc: DocVersion): Pagination {
  const footnoteById = new Map(doc.footnotes.map((f) => [f.id, f]));
  const pages: Page[] = [];
  const pageOfBlock = new Map<string, number>();
  let currentBlocks: PlacedBlock[] = [];
  let usedLines = 0;

  const flush = () => {
    if (currentBlocks.length === 0) return;
    const pageNumber = pages.length + 1;
    const footnotes: Footnote[] = [];
    const seen = new Set<string>();
    for (const b of currentBlocks) {
      for (const fid of b.footnoteIds ?? []) {
        const fn = footnoteById.get(fid);
        if (fn && !seen.has(fid)) {
          seen.add(fid);
          footnotes.push(fn);
        }
      }
    }
    for (const b of currentBlocks) pageOfBlock.set(b.id, pageNumber);
    pages.push({ pageNumber, blocks: currentBlocks, footnotes });
    currentBlocks = [];
    usedLines = 0;
  };

  for (const section of doc.sections) {
    flush();
    usedLines += SECTION_HEADING_LINES;
    for (const block of section.blocks) {
      if (usedLines + block.lines > PAGE_LINE_CAPACITY && currentBlocks.length > 0) {
        flush();
      }
      currentBlocks.push({
        ...block,
        page: pages.length + 1,
        sectionId: section.id,
        sectionTitle: section.title
      });
      usedLines += block.lines;
    }
  }
  flush();
  return { pages, pageOfBlock };
}
