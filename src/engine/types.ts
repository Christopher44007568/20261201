/** 源表头字段:支持多层表头路径,如 ["基本信息", "姓名"] */
export interface HeaderField {
  id: string;
  path: string[];
  sample?: string;
}

export type FieldType = 'string' | 'number' | 'date' | 'boolean';

/** 目标 Schema 字段 */
export interface TargetField {
  id: string;
  name: string;
  aliases: string[];
  type: FieldType;
  unit?: string;
  required?: boolean;
  /** 复合字段:由多个来源拼接/组合而成 */
  composite?: { separator: string };
}

/** 语言/缩略词词表 */
export interface Vocab {
  /** 缩略词 -> 全称(小写半角) */
  abbreviations: Record<string, string>;
  /** 同义词组:组内词互为等价(跨语言) */
  synonyms: string[][];
  /** 单位换算:canonical unit -> { alias: factor } */
  units: Record<string, Record<string, number>>;
}

export type TransformOp =
  | { kind: 'trim' }
  | { kind: 'fullToHalf' }
  | { kind: 'halfToFull' }
  | { kind: 'case'; mode: 'upper' | 'lower' }
  | { kind: 'toNumber' }
  | { kind: 'toDate'; format: string }
  | { kind: 'unit'; from: string; to: string }
  | { kind: 'map'; dict: Record<string, string> };

export interface Candidate {
  headerId: string;
  score: number;
  /** 可解释理由链,如 "别名传递: 数量 -> qty -> quantity" */
  reasons: string[];
}

export interface Mapping {
  targetId: string;
  /** 用户确认或系统推荐的来源(复合字段可有多个) */
  sources: string[];
  candidates: Candidate[];
  transforms: TransformOp[];
  status: 'auto' | 'manual' | 'unmapped' | 'ambiguous';
  /** 转换后的样例值(复合字段为拼接结果) */
  preview?: string;
}

export type ConflictKind =
  | 'ambiguous-target' // 一个目标有多个高分来源
  | 'shared-source' // 一个来源被多个目标使用
  | 'alias-cycle' // 别名循环
  | 'unit-mismatch'; // 单位不一致

export interface Conflict {
  id: string;
  kind: ConflictKind;
  message: string;
  targetIds: string[];
  headerIds: string[];
  resolved: boolean;
}

export interface EngineInput {
  headers: HeaderField[];
  targets: TargetField[];
  vocab: Vocab;
}

export interface SavedConfig {
  version: 1;
  decisions: Record<string, { sources: string[]; transforms: TransformOp[] }>;
}
