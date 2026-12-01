import { PAGE_BITS, PAGE_MASK, type SeenPages } from './types';

/** 每页 4096 个序号，用 128 个 Uint32 承载位图 */
const WORDS_PER_PAGE = 4096 >> 5;

export function createSeen(): SeenPages {
  return { pages: {}, seenCount: 0 };
}

/** 标记序号已出现；返回该序号此前是否已存在（用于重复判定） */
export function markSeen(seen: SeenPages, seq: number): boolean {
  const pageIndex = seq >>> PAGE_BITS;
  let page = seen.pages[pageIndex];
  if (!page) {
    page = new Uint32Array(WORDS_PER_PAGE);
    seen.pages[pageIndex] = page;
  }
  const offset = seq & PAGE_MASK;
  const wordIndex = offset >>> 5;
  const bit = 1 << (offset & 31);
  const exists = (page[wordIndex] & bit) !== 0;
  if (!exists) {
    page[wordIndex] |= bit;
    seen.seenCount += 1;
  }
  return exists;
}

export function hasSeen(seen: SeenPages, seq: number): boolean {
  const page = seen.pages[seq >>> PAGE_BITS];
  if (!page) return false;
  const offset = seq & PAGE_MASK;
  return (page[offset >>> 5] & (1 << (offset & 31))) !== 0;
}

/** 清除某个序号的标记（重排冲突段时使用） */
export function unmarkSeen(seen: SeenPages, seq: number): void {
  const page = seen.pages[seq >>> PAGE_BITS];
  if (!page) return;
  const offset = seq & PAGE_MASK;
  const wordIndex = offset >>> 5;
  const bit = 1 << (offset & 31);
  if (page[wordIndex] & bit) {
    page[wordIndex] &= ~bit;
    seen.seenCount -= 1;
  }
}

/** 深拷贝位图（建立断点快照时使用，结构化克隆无法直接克隆 Map 之外的视图） */
export function cloneSeen(seen: SeenPages): SeenPages {
  const pages: Record<number, Uint32Array> = {};
  for (const key of Object.keys(seen.pages)) {
    pages[Number(key)] = new Uint32Array(seen.pages[Number(key)]);
  }
  return { pages, seenCount: seen.seenCount };
}
