import { describe, expect, it } from 'vitest';
import { computeGeometry, packBlocks } from './paginate';
import type { Block, PageSettings } from '../types';
import { DEFAULT_SETTINGS } from '../constants';

function block(id: string, heightPx: number, extra?: Partial<Block>): Block {
  return {
    id,
    kind: 'group',
    groupKey: extra?.groupKey ?? id,
    rowIds: extra?.rowIds ?? [`${id}-0`],
    heightPx,
    pinned: extra?.pinned ?? false,
    overflow: extra?.overflow ?? false,
  };
}

describe('packBlocks', () => {
  it('同一块不会被拆到两页，超出剩余容量时换页', () => {
    const blocks = [block('A', 60), block('B', 60), block('C', 30)];
    const pages = packBlocks({
      blocks,
      usableHeightPx: 100,
      headerHeightPx: 10,
      repeatHeader: true,
    });
    expect(pages).toHaveLength(2);
    expect(pages[0].blocks.map((item) => item.id)).toEqual(['A']);
    expect(pages[1].blocks.map((item) => item.id)).toEqual(['B', 'C']);
    expect(pages[0].reservedHeaderPx).toBe(10);
  });

  it('不重复表头时不预留表头高度', () => {
    const blocks = [block('A', 95), block('B', 5)];
    const pages = packBlocks({
      blocks,
      usableHeightPx: 100,
      headerHeightPx: 10,
      repeatHeader: false,
    });
    expect(pages).toHaveLength(1);
    expect(pages[0].reservedHeaderPx).toBe(0);
  });

  it('超高块独占一页并标记溢出，且不影响后续块装填', () => {
    const blocks = [block('A', 30), block('BIG', 140, { overflow: true }), block('C', 20)];
    const pages = packBlocks({
      blocks,
      usableHeightPx: 100,
      headerHeightPx: 0,
      repeatHeader: true,
    });
    expect(pages.map((page) => page.blocks.map((item) => item.id))).toEqual([
      ['A'],
      ['BIG'],
      ['C'],
    ]);
    expect(pages[1].hasOverflowBlock).toBe(true);
  });

  it('每个页面输出行范围与覆盖分组清单', () => {
    const blocks = [
      block('A', 20, { rowIds: ['r0', 'r1'], groupKey: 'G1' }),
      block('B', 20, { rowIds: ['r2'], groupKey: 'G2' }),
    ];
    const pages = packBlocks({
      blocks,
      usableHeightPx: 100,
      headerHeightPx: 0,
      repeatHeader: true,
    });
    expect(pages[0].ranges).toEqual([
      { startRowId: 'r0', endRowId: 'r1' },
      { startRowId: 'r2', endRowId: 'r2' },
    ]);
    expect(pages[0].groups).toEqual(['G1', 'G2']);
    expect(pages[0].rowCount).toBe(3);
  });

  it('空块列表返回空分页', () => {
    expect(
      packBlocks({ blocks: [], usableHeightPx: 100, headerHeightPx: 10, repeatHeader: true }),
    ).toEqual([]);
  });
});

describe('computeGeometry', () => {
  it('页边距增大时可用高度减小', () => {
    const compact = computeGeometry(DEFAULT_SETTINGS);
    const spacious = computeGeometry({
      ...DEFAULT_SETTINGS,
      marginTopMm: DEFAULT_SETTINGS.marginTopMm + 10,
      marginBottomMm: DEFAULT_SETTINGS.marginBottomMm + 10,
    });
    expect(spacious.usableHeightPx).toBeLessThan(compact.usableHeightPx);
    expect(spacious.usableHeightPx).toBeCloseTo(compact.usableHeightPx - 20 * (96 / 25.4), 5);
  });

  it('横向时宽高互换', () => {
    const portrait = computeGeometry(DEFAULT_SETTINGS);
    const landscape = computeGeometry({ ...DEFAULT_SETTINGS, orientation: 'landscape' });
    expect(landscape.pageWidthPx).toBeCloseTo(portrait.pageHeightPx, 5);
    expect(landscape.pageHeightPx).toBeCloseTo(portrait.pageWidthPx, 5);
  });

  it('不同纸张尺寸产出不同页面高度', () => {
    const a4 = computeGeometry(DEFAULT_SETTINGS);
    const legal = computeGeometry({ ...DEFAULT_SETTINGS, pageSize: 'Legal' });
    expect(legal.pageHeightPx).toBeGreaterThan(a4.pageHeightPx);
  });
});

describe('分页结果随字体与页边距重新计算', () => {
  const settings: PageSettings = DEFAULT_SETTINGS;

  it('容量随页边距变化，进而改变页数', () => {
    const blocks = [block('A', 70), block('B', 70)];
    const narrowMargins = computeGeometry(settings);
    const wideMargins = computeGeometry({
      ...settings,
      marginTopMm: 40,
      marginBottomMm: 40,
    });
    const pagesNarrow = packBlocks({
      blocks,
      usableHeightPx: narrowMargins.usableHeightPx,
      headerHeightPx: 20,
      repeatHeader: true,
    });
    const pagesWide = packBlocks({
      blocks,
      usableHeightPx: wideMargins.usableHeightPx,
      headerHeightPx: 20,
      repeatHeader: true,
    });
    expect(pagesWide.length).toBeGreaterThanOrEqual(pagesNarrow.length);
  });
});
