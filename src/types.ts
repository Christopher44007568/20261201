export type Side = 'zh' | 'en';

export type ReviewStatus = 'pending' | 'reviewed' | 'ignored';

export type CheckType = 'numbering' | 'amount' | 'date' | 'definition';

export type CheckVerdict = 'match' | 'mismatch' | 'missing';

export interface Paragraph {
  id: string;
  side: Side;
  order: number;
  text: string;
}

export interface CheckResult {
  type: CheckType;
  verdict: CheckVerdict;
  label: string;
  zhValues: string[];
  enValues: string[];
  detail: string;
}

export interface Alignment {
  id: string;
  zhId: string;
  enId: string;
  status: ReviewStatus;
  /** Difference resolution state keyed by check type. */
  resolutions: Partial<Record<CheckType, ReviewStatus>>;
  note: string;
  createdAt: number;
}

export interface DocState {
  paragraphs: Paragraph[];
  loadedAt: number | null;
  fileName: string | null;
}

export interface ReviewState {
  zh: DocState;
  en: DocState;
  alignments: Alignment[];
}

export const CHECK_TYPE_LABELS: Record<CheckType, string> = {
  numbering: '编号',
  amount: '金额',
  date: '日期',
  definition: '定义词',
};

export const STATUS_LABELS: Record<ReviewStatus, string> = {
  pending: '待审阅',
  reviewed: '已确认',
  ignored: '已忽略',
};
