import type { AnchorState, CommentStatus } from '../core/types';

export const STATE_LABEL: Record<AnchorState, string> = {
  exact: '精确定位',
  'paragraph-shifted': '段落已移动',
  'in-paragraph-shifted': '段内已漂移',
  relocated: '已自动重定位',
  ambiguous: '定位歧义',
  orphan: '锚点失效',
};

export const STATUS_LABEL: Record<CommentStatus, string> = {
  open: '待处理',
  'in-progress': '处理中',
  resolved: '已解决',
  rejected: '已驳回',
};

export const STATUS_OPTIONS: CommentStatus[] = [
  'open',
  'in-progress',
  'resolved',
  'rejected',
];

export function formatTime(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
