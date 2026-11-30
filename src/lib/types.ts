export type BranchId = 'edit' | 'review';

export const BRANCH_LABELS: Record<BranchId, string> = {
  edit: '编辑分支',
  review: '审查分支',
};

export interface LabelEntry {
  /** 条目编号，如 EX-001 */
  id: string;
  /** 展览分区 */
  section: string;
  titleZh: string;
  titleEn: string;
  bodyZh: string;
  bodyEn: string;
}

export interface Draft {
  entry: LabelEntry;
  /** 分支内是否已提交；未提交的文本受发布保护 */
  committed: boolean;
  updatedAt: number;
}

export interface GlossaryTerm {
  id: string;
  zh: string;
  en: string;
  note: string;
}

export interface AppState {
  published: Record<string, LabelEntry>;
  branches: Record<BranchId, Record<string, Draft>>;
  glossary: GlossaryTerm[];
}

export const ENTRY_FIELDS = [
  { key: 'section', label: '展览分区' },
  { key: 'titleZh', label: '标题（中）' },
  { key: 'titleEn', label: '标题（英）' },
  { key: 'bodyZh', label: '正文（中）' },
  { key: 'bodyEn', label: '正文（英）' },
] as const;

export type EntryFieldKey = (typeof ENTRY_FIELDS)[number]['key'];

export function emptyEntry(id: string): LabelEntry {
  return { id, section: '', titleZh: '', titleEn: '', bodyZh: '', bodyEn: '' };
}
