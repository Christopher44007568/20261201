import type {
  Block,
  PageSettings,
  PaginationPage,
  PaginationResult,
  PageRange,
} from '../types';
import { PAGE_DIMENSIONS_MM, PX_PER_MM } from '../constants';

export interface PageGeometry {
  pageWidthPx: number;
  pageHeightPx: number;
  usableWidthPx: number;
  usableHeightPx: number;
}

export function computeGeometry(settings: PageSettings): PageGeometry {
  const dimension = PAGE_DIMENSIONS_MM[settings.pageSize];
  const landscape = settings.orientation === 'landscape';
  const widthMm = landscape ? dimension.height : dimension.width;
  const heightMm = landscape ? dimension.width : dimension.height;
  const pageWidthPx = widthMm * PX_PER_MM;
  const pageHeightPx = heightMm * PX_PER_MM;
  return {
    pageWidthPx,
    pageHeightPx,
    usableWidthPx:
      pageWidthPx - (settings.marginLeftMm + settings.marginRightMm) * PX_PER_MM,
    usableHeightPx:
      pageHeightPx - (settings.marginTopMm + settings.marginBottomMm) * PX_PER_MM,
  };
}

function buildRanges(blocks: Block[]): PageRange[] {
  const ranges: PageRange[] = [];
  for (const block of blocks) {
    ranges.push({
      startRowId: block.rowIds[0],
      endRowId: block.rowIds[block.rowIds.length - 1],
    });
  }
  return ranges;
}

export interface PackInput {
  blocks: Block[];
  usableHeightPx: number;
  headerHeightPx: number;
  repeatHeader: boolean;
}

/**
 * 贪心装填：块顺序保持不变，当前页放不下就换页；任何块都不会被切到两页。
 * 每页（含首页）预留重复表头高度；超高块独占一页并标记溢出。
 */
export function packBlocks(input: PackInput): PaginationPage[] {
  const { blocks, usableHeightPx, headerHeightPx, repeatHeader } = input;
  const reservedHeaderPx = repeatHeader ? headerHeightPx : 0;
  const capacity = Math.max(usableHeightPx - reservedHeaderPx, 0);
  const pages: PaginationPage[] = [];

  let pageBlocks: Block[] = [];
  let usedHeight = 0;

  const flush = () => {
    if (pageBlocks.length === 0) {
      return;
    }
    const rowIds = pageBlocks.flatMap((block) => block.rowIds);
    const groups = [...new Set(pageBlocks.map((block) => block.groupKey).filter((key): key is string => key !== null))];
    pages.push({
      index: pages.length,
      blocks: pageBlocks,
      rowCount: rowIds.length,
      rowIds,
      groups,
      contentHeightPx: usedHeight,
      reservedHeaderPx,
      usableHeightPx,
      hasOverflowBlock: pageBlocks.some((block) => block.overflow),
      ranges: buildRanges(pageBlocks),
    });
    pageBlocks = [];
    usedHeight = 0;
  };

  for (const block of blocks) {
    if (pageBlocks.length > 0 && usedHeight + block.heightPx > capacity) {
      flush();
    }
    pageBlocks.push(block);
    usedHeight += block.heightPx;
    if (block.overflow) {
      flush();
    }
  }
  flush();

  return pages;
}

export function assembleResult(
  settings: PageSettings,
  blocks: Block[],
  headerHeightPx: number,
): PaginationResult {
  const geometry = computeGeometry(settings);
  const pages = packBlocks({
    blocks,
    usableHeightPx: geometry.usableHeightPx,
    headerHeightPx,
    repeatHeader: settings.repeatHeader,
  });
  return {
    pages,
    blocks,
    pageWidthPx: geometry.pageWidthPx,
    pageHeightPx: geometry.pageHeightPx,
    usableHeightPx: geometry.usableHeightPx,
    headerHeightPx,
  };
}
