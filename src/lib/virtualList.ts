export interface MeasuredItem {
  height: number;
  offset: number;
}

export const DEFAULT_ROW_HEIGHT = 92;

/** 依据已测量高度计算每项的累计偏移与总高度 */
export function buildMeasurements(
  count: number,
  heights: number[],
  estimatedHeight = DEFAULT_ROW_HEIGHT
): { items: MeasuredItem[]; totalHeight: number } {
  const items: MeasuredItem[] = new Array(count);
  let offset = 0;
  for (let index = 0; index < count; index += 1) {
    const height = heights[index] ?? estimatedHeight;
    items[index] = { height, offset };
    offset += height;
  }
  return { items, totalHeight: offset };
}

/** 二分查找第一个 offset + height 越过 scrollTop 的项 */
export function findStartIndex(items: MeasuredItem[], scrollTop: number): number {
  let low = 0;
  let high = items.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (items[mid].offset + items[mid].height <= scrollTop) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }
  return low;
}

export function visibleRange(
  items: MeasuredItem[],
  scrollTop: number,
  viewportHeight: number,
  overscan: number
): { start: number; end: number } {
  if (items.length === 0) return { start: 0, end: 0 };
  const start = Math.max(0, findStartIndex(items, scrollTop) - overscan);
  let end = start;
  const bottom = scrollTop + viewportHeight + overscan;
  while (end < items.length && items[end].offset < bottom) end += 1;
  return { start, end: Math.min(items.length, end + overscan) };
}
