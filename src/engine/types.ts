export type TokenType =
  | "number"
  | "string"
  | "ident"
  | "ruleRef"
  | "op"
  | "lparen"
  | "rparen"
  | "question"
  | "colon"
  | "eof";

export interface Token {
  type: TokenType;
  value: string;
  pos: number;
}

export type Expr =
  | { kind: "num"; value: number }
  | { kind: "str"; value: string }
  | { kind: "bool"; value: boolean }
  | { kind: "field"; name: string }
  | { kind: "ruleRef"; name: string }
  | { kind: "unary"; op: "-" | "!"; operand: Expr }
  | { kind: "binary"; op: string; left: Expr; right: Expr }
  | { kind: "cond"; id: number; cond: Expr; then: Expr; else: Expr };

export interface Rule {
  id: string;
  name: string;
  expression: string;
}

export type Expectation = "pass" | "fail" | "boundary";

export interface Sample {
  id: string;
  name: string;
  /** JSON 对象文本，键为字段名 */
  data: string;
  expectation: Expectation;
}

export type Outcome = "pass" | "fail" | "boundary";

export type SampleStatus =
  | { kind: "match"; outcome: Outcome }
  | { kind: "mismatch"; outcome: Outcome }
  | { kind: "error"; message: string };

export class EvalError extends Error {}

export interface BranchKey {
  ruleId: string;
  condId: number;
  branch: "then" | "else";
}

export interface BranchInfo {
  ruleId: string;
  condId: number;
  /** 条件表达式的源码片段，用于展示 */
  label: string;
}

export interface EvalTrace {
  /** 命中的比较最小边距（数值比较 |left-right| 的最小值） */
  minMargin: number;
  /** 本次求值走过的分支 */
  taken: BranchKey[];
}
