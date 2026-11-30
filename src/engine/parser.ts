import type { Expr, Token } from "./types";
import { EvalError } from "./types";
import { tokenize } from "./tokenizer";

export interface ParseResult {
  ast: Expr;
  /** 每个条件节点的 id 与条件源码片段 */
  conds: { id: number; label: string }[];
}

export function parse(src: string): ParseResult {
  const tokens = tokenize(src);
  let pos = 0;
  const conds: { id: number; label: string }[] = [];
  let nextCondId = 1;

  const peek = () => tokens[pos];
  const advance = () => tokens[pos++];
  const expect = (type: Token["type"], what: string): Token => {
    const t = peek();
    if (t.type !== type)
      throw new EvalError(`位置 ${t.pos}: 期望 ${what}，却遇到 “${t.value || "结束"}”`);
    return advance();
  };
  const isOp = (...ops: string[]) => {
    const t = peek();
    return t.type === "op" && ops.includes(t.value);
  };

  function parseExpr(): Expr {
    return parseTernary();
  }

  function parseTernary(): Expr {
    const condStart = peek().pos;
    const cond = parseOr();
    if (peek().type !== "question") return cond;
    const q = advance();
    const thenExpr = parseExpr();
    expect("colon", "“:”");
    const elseExpr = parseExpr();
    const id = nextCondId++;
    conds.push({ id, label: src.slice(condStart, q.pos).trim() });
    return { kind: "cond", id, cond, then: thenExpr, else: elseExpr };
  }

  function parseOr(): Expr {
    let left = parseAnd();
    while (isOp("or", "||")) {
      advance();
      left = { kind: "binary", op: "or", left, right: parseAnd() };
    }
    return left;
  }

  function parseAnd(): Expr {
    let left = parseNot();
    while (isOp("and", "&&")) {
      advance();
      left = { kind: "binary", op: "and", left, right: parseNot() };
    }
    return left;
  }

  function parseNot(): Expr {
    if (isOp("not", "!")) {
      advance();
      return { kind: "unary", op: "!", operand: parseNot() };
    }
    return parseComparison();
  }

  const CMP_OPS = ["==", "!=", "<", "<=", ">", ">="];

  function parseComparison(): Expr {
    const left = parseAdditive();
    const t = peek();
    if (t.type === "op" && CMP_OPS.includes(t.value)) {
      advance();
      return { kind: "binary", op: t.value, left, right: parseAdditive() };
    }
    return left;
  }

  function parseAdditive(): Expr {
    let left = parseMultiplicative();
    while (isOp("+", "-")) {
      const op = advance().value;
      left = { kind: "binary", op, left, right: parseMultiplicative() };
    }
    return left;
  }

  function parseMultiplicative(): Expr {
    let left = parseUnary();
    while (isOp("*", "/", "%")) {
      const op = advance().value;
      left = { kind: "binary", op, left, right: parseUnary() };
    }
    return left;
  }

  function parseUnary(): Expr {
    if (isOp("-")) {
      advance();
      return { kind: "unary", op: "-", operand: parseUnary() };
    }
    return parsePrimary();
  }

  function parsePrimary(): Expr {
    const t = peek();
    if (t.type === "number") {
      advance();
      return { kind: "num", value: Number(t.value) };
    }
    if (t.type === "string") {
      advance();
      return { kind: "str", value: t.value };
    }
    if (t.type === "ident") {
      advance();
      if (t.value === "true") return { kind: "bool", value: true };
      if (t.value === "false") return { kind: "bool", value: false };
      return { kind: "field", name: t.value };
    }
    if (t.type === "ruleRef") {
      advance();
      return { kind: "ruleRef", name: t.value };
    }
    if (t.type === "lparen") {
      advance();
      const e = parseExpr();
      expect("rparen", "“)”");
      return e;
    }
    throw new EvalError(
      `位置 ${t.pos}: 意外的 “${t.value || "表达式结束"}”`,
    );
  }

  const ast = parseExpr();
  const last = peek();
  if (last.type !== "eof")
    throw new EvalError(`位置 ${last.pos}: 表达式在 “${last.value}” 后仍有内容`);
  return { ast, conds };
}

/** 提取表达式中引用的规则名（@规则名） */
export function extractRuleRefs(src: string): string[] {
  try {
    return tokenize(src)
      .filter((t) => t.type === "ruleRef")
      .map((t) => t.value);
  } catch {
    return [];
  }
}
