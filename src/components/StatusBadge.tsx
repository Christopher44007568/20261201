import type { ReviewStatus } from '../types';

const LABELS: Record<ReviewStatus, string> = {
  pending: '待审阅',
  reviewed: '已确认',
  ignored: '已忽略',
};

export function StatusBadge({ status }: { status: ReviewStatus }) {
  return <span className={`badge badge-${status}`}>{LABELS[status]}</span>;
}
