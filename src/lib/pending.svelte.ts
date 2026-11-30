import type { AffectedEntry } from './glossary';

export interface PendingTermChange {
  termId: string;
  oldZh: string;
  oldEn: string;
  newZh: string;
  newEn: string;
  affected: AffectedEntry[];
  applied: Set<string>;
}

/**
 * 术语变更的待确认队列。放在模块级状态中，
 * 切换视图（条目编辑 / 对比 / 术语表）时不丢失。
 */
export const glossaryPending = $state<{ current: PendingTermChange | null }>({
  current: null,
});
