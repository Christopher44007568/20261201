/** 问题严重级别 */
export type Severity = 'error' | 'warning' | 'info';

/**
 * 结构问题类型：
 * - 所有问题只记录、不删除数据；修复器负责让重建结果仍然满足结构不变量。
 */
export type IssueCode =
  | 'PARSE_ERROR'
  | 'DUPLICATE_CHAPTER_ID'
  | 'DUPLICATE_PARAGRAPH_ID'
  | 'MISSING_CHAPTER'
  | 'ORPHAN_PARAGRAPH'
  | 'DANGLING_FILE_REF'
  | 'DUPLICATE_HASH'
  | 'CROSS_FILE_SPAN'
  | 'EMPTY_CHAPTER'
  | 'CHAPTER_CYCLE'
  | 'UNUSED_FILE';

export interface IssueRefs {
  chapterId?: string;
  paragraphId?: string;
  fileId?: string;
  hash?: string;
  extra?: string;
}

export interface Issue {
  code: IssueCode;
  severity: Severity;
  message: string;
  refs: IssueRefs;
}

/** 输入：章节 JSON 的单条记录 */
export interface InputChapter {
  id: string;
  title?: string;
  parentId?: string | null;
  order?: number;
  [key: string]: unknown;
}

/** 输入：段落索引的单条记录 */
export interface InputParagraph {
  id: string;
  chapterId?: string | null;
  fileId?: string | null;
  hash?: string | null;
  text?: string;
  order?: number;
  /** 跨文件段落：显式给出每个文件内的区间 */
  spans?: InputSpan[];
  [key: string]: unknown;
}

export interface InputSpan {
  fileId: string;
  start?: number | null;
  end?: number | null;
}

/** 输入：文件清单的单条记录 */
export interface InputFile {
  id: string;
  path?: string;
  name?: string;
  size?: number;
  hash?: string | null;
  [key: string]: unknown;
}

/** 输入集合：每个来源允许是数组或带包装键的对象 */
export interface CorpusInputs {
  chapters: InputChapter[];
  paragraphs: InputParagraph[];
  files: InputFile[];
}

export interface RebuiltSpan {
  fileId: string;
  start: number | null;
  end: number | null;
  dangling: boolean;
}

export interface RebuiltChapter {
  id: string;
  title: string;
  parentId: string | null;
  order: number;
  /** 直接子章节 id（已按 order/title 排序） */
  childIds: string[];
  /** 直属段落 id（不含子章节） */
  paragraphIds: string[];
  /** 整棵子树的段落总数 */
  subtreeParagraphCount: number;
  /** 合成占位章节（缺失章节 / 孤儿桶），源数据中不存在 */
  isPlaceholder: boolean;
}

export interface RebuiltParagraph {
  id: string;
  /** 重建后保证：始终指向一个存在的章节，即恰好一个父章节 */
  chapterId: string;
  order: number;
  hash: string | null;
  text: string;
  /** 段落触及的全部文件（跨文件时长度 > 1） */
  fileIds: string[];
  spans: RebuiltSpan[];
  /** 哈希与其他段落重复 */
  duplicateHash: boolean;
  /** 引用了清单中不存在的文件 */
  dangling: boolean;
  /** 原始输入记录，导出时保留全部未识别字段 */
  raw: Record<string, unknown>;
}

export interface RebuiltFile {
  id: string;
  path: string;
  size: number | null;
  hash: string | null;
  referencedBy: string[];
}

export interface RebuildStats {
  chapterCount: number;
  paragraphCount: number;
  fileCount: number;
  placeholderChapterCount: number;
  orphanParagraphCount: number;
  danglingParagraphCount: number;
  duplicateHashGroupCount: number;
  crossFileParagraphCount: number;
  issueCount: number;
  errorCount: number;
  warningCount: number;
}

export interface RebuildResult {
  generatedAt: string;
  rootChapterIds: string[];
  chapters: RebuiltChapter[];
  paragraphs: RebuiltParagraph[];
  files: RebuiltFile[];
  issues: Issue[];
  stats: RebuildStats;
}

/** 导出的新索引格式 */
export interface CorpusIndex {
  schemaVersion: 1;
  generatedAt: string;
  stats: RebuildStats;
  rootChapterIds: string[];
  chapters: RebuiltChapter[];
  /** 扁平段落索引：paragraphId -> 唯一父章节 id */
  paragraphIndex: Record<string, string>;
  paragraphs: RebuiltParagraph[];
  files: RebuiltFile[];
  issues: Issue[];
}

export const ORPHAN_CHAPTER_ID = '__orphan_bucket__';
