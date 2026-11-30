export type IssueType = "forbidden" | "whitespace" | "speaker" | "glossaryCase";

export const ISSUE_LABELS: Record<IssueType, string> = {
  forbidden: "禁用标记",
  whitespace: "连续空白",
  speaker: "说话人标签",
  glossaryCase: "词表大小写冲突",
};

export interface TranscriptFile {
  id: string;
  name: string;
  /** 当前（可能已修复）内容 */
  content: string;
  /** 导入时的原始内容，用于对比与恢复 */
  originalContent: string;
  /** 是否纳入交付包与统计 */
  included: boolean;
}

export interface GlossaryFile {
  id: string;
  name: string;
  entries: string[];
}

export interface Finding {
  fileId: string;
  type: IssueType;
  /** 命中起始/结束偏移（基于文件内容） */
  start: number;
  end: number;
  /** 命中的原文片段 */
  match: string;
  /** 建议替换文本 */
  replacement: string;
  /** 命中所在行号（1 起） */
  line: number;
  /** 补充说明（如词表规范写法） */
  note?: string;
}

export interface FixRecord {
  id: string;
  fileId: string;
  fileName: string;
  type: IssueType;
  line: number;
  /** 修复前上下文（含命中片段） */
  beforeContext: string;
  /** 修复前命中片段 */
  beforeMatch: string;
  /** 修复后上下文（含替换结果） */
  afterContext: string;
  /** 修复后替换结果 */
  afterMatch: string;
  time: string;
}

export interface AppState {
  files: TranscriptFile[];
  glossaries: GlossaryFile[];
  forbiddenTokens: string[];
  fixes: FixRecord[];
}

export const DEFAULT_FORBIDDEN_TOKENS = [
  "<unk>",
  "[unk]",
  "[inaudible]",
  "[听不清]",
  "[未知]",
  "###",
  "FIXME",
  "TODO",
];
