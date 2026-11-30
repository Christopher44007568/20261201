/** 层级：章 > 节 > 条 > 款 > 项 */
export type Level = 'chapter' | 'section' | 'article' | 'paragraph' | 'item';

export const LEVEL_ORDER: Level[] = ['chapter', 'section', 'article', 'paragraph', 'item'];

export const LEVEL_LABEL: Record<Level, string> = {
  chapter: '章',
  section: '节',
  article: '条',
  paragraph: '款',
  item: '项',
};

/** 各层级可选编号格式 */
export type NumberFormat =
  | 'chinese'        // 第一章 / 第三条
  | 'arabic'         // 第1章 / 第3条
  | 'paren-chinese'  // （一）
  | 'paren-chinese-full' // 第（一）款
  | 'paren-arabic'   // （1）
  | 'dot-arabic'     // 1.
  | 'dunhao-arabic'  // 1、
  | 'dunhao-chinese';// 一、

export interface LevelFormatConfig {
  chapter: 'chinese' | 'arabic';
  section: 'chinese' | 'arabic';
  article: 'chinese' | 'arabic';
  paragraph: 'paren-chinese' | 'paren-arabic' | 'dunhao-chinese' | 'dunhao-arabic';
  item: 'dot-arabic' | 'dunhao-arabic' | 'paren-arabic' | 'paren-chinese';
}

export const DEFAULT_FORMATS: LevelFormatConfig = {
  chapter: 'chinese',
  section: 'chinese',
  article: 'chinese',
  paragraph: 'paren-chinese',
  item: 'dot-arabic',
};

/** 文档中的一个标题（条款节点） */
export interface Heading {
  level: Level;
  /** 原文中的编号数字（已解析） */
  oldNumber: number;
  /** 重排后的新编号 */
  newNumber: number;
  /** 所在行号（1 起） */
  line: number;
  /** 编号 token 在行内的起止列（0 起，半开区间） */
  start: number;
  end: number;
  /** 匹配到的原始编号文本（含“第…章”等完整前缀后缀） */
  raw: string;
  /** 层级路径，如 [1,2,3] 表示 第一章 第二节 第三条 */
  path: number[];
}

/** 正文中的交叉引用 */
export interface Reference {
  /** 引用目标层级 */
  level: Level;
  /** 引用写明的编号（按原文解析） */
  oldNumber: number;
  line: number;
  start: number;
  end: number;
  raw: string;
  /** 链式引用的上级上下文（用于“第五条第二款”这类组合引用） */
  contextPath: { level: Level; number: number }[];
  /** 解析后指向的标题（可能为 null = 目标不存在） */
  target: Heading | null;
}

export type IssueKind = 'gap' | 'duplicate' | 'disorder' | 'dangling';

export interface Issue {
  kind: IssueKind;
  level: Level;
  line: number;
  column: number;
  raw: string;
  message: string;
}

export interface Change {
  kind: 'heading' | 'reference';
  level: Level;
  line: number;
  column: number;
  before: string;
  after: string;
}

export interface AnalysisResult {
  headings: Heading[];
  references: Reference[];
  issues: Issue[];
  /** 预览：应用重排后的完整文本 */
  previewText: string;
  changes: Change[];
}
