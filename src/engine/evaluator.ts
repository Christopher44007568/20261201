import type { BranchKey, EvalTrace, Expr, Rule } from "./types";
import { EvalError } from "./types";

export interface EvalContext {
  fields: Record<string, unknown>;
  /** 规则名 -> 已解析 AST（调用方保证无循环、无缺失引用） */
  rules: Map<string, { id: string; ast: Expr }>;
  trace: EvalTrace;
  depth: number;
}

const MAX_DEPTH = 200;

function toBool(v: unknown): boolean {
  return Boolean(v);
}

function toNumber(v: unknown, what: string): number {
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  throw new EvalError(`${what} 需要数字，实际为 ${JSON.stringify(v)}`);
}

function evalExpr(expr: Expr, ruleId: string, ctx: EvalContext): unknown {
  switch (expr.kind) {
    case "num":
    case "str":
    case "bool":
      return expr.value;
    case "field": {
      if (!(expr.name in ctx.fields))
        throw new EvalError(`样例数据缺少字段 “${expr.name}”`);
      return ctx.fields[expr.name];
    }
    case "ruleRef": {
      const target = ctx.rules.get(expr.name);
      if (!target) throw new EvalError(`引用了不存在的规则 “@${expr.name}”`);
      if (ctx.depth > MAX_DEPTH)
        throw new EvalError(`规则嵌套过深（疑似循环），在 “@${expr.name}” 处停止`);
      return evalExpr(target.ast, target.id, { ...ctx, depth: ctx.depth + 1 });
    }
    case "unary": {
      const v = evalExpr(expr.operand, ruleId, ctx);
      if (expr.op === "-") return -toNumber(v, "取负");
      return !toBool(v);
    }
    case "binary":
      return evalBinary(expr, ruleId, ctx);
    case "cond": {
      const c = toBool(evalExpr(expr.cond, ruleId, ctx));
      const key: BranchKey = {
        ruleId,
        condId: expr.id,
        branch: c ? "then" : "else",
      };
      ctx.trace.taken.push(key);
      return evalExpr(c ? expr.then : expr.else, ruleId, ctx);
    }
  }
}

function evalBinary(
  expr: Extract<Expr, { kind: "binary" }>,
  ruleId: string,
  ctx: EvalContext,
): unknown {
  const { op } = expr;
  if (op === "and") {
    const l = toBool(evalExpr(expr.left, ruleId, ctx));
    return l && toBool(evalExpr(expr.right, ruleId, ctx));
  }
  if (op === "or") {
    const l = toBool(evalExpr(expr.left, ruleId, ctx));
    return l || toBool(evalExpr(expr.right, ruleId, ctx));
  }
  const l = evalExpr(expr.left, ruleId, ctx);
  const r = evalExpr(expr.right, ruleId, ctx);
  switch (op) {
    case "+":
      if (typeof l === "string" || typeof r === "string")
        return String(l) + String(r);
      return toNumber(l, "加法") + toNumber(r, "加法");
    case "-":
      return toNumber(l, "减法") - toNumber(r, "减法");
    case "*":
      return toNumber(l, "乘法") * toNumber(r, "乘法");
    case "/":
      return toNumber(l, "除法") / toNumber(r, "除法");
    case "%":
      return toNumber(l, "取余") % toNumber(r, "取余");
    case "==":
      return l === r;
    case "!=":
      return l !== r;
    case "<":
    case "<=":
    case ">":
    case ">=": {
      const ln = toNumber(l, "比较");
      const rn = toNumber(r, "比较");
      const margin = Math.abs(ln - rn);
      if (margin < ctx.trace.minMargin) ctx.trace.minMargin = margin;
      if (op === "<") return ln < rn;
      if (op === "<=") return ln <= rn;
      if (op === ">") return ln > rn;
      return ln >= rn;
    }
    default:
      throw new EvalError(`未知运算符 “${op}”`);
  }
}

export function evaluateRule(
  ruleName: string,
  fields: Record<string, unknown>,
  rules: Map<string, { id: string; ast: Expr }>,
): { value: unknown; trace: EvalTrace } {
  const entry = rules.get(ruleName);
  if (!entry) throw new EvalError(`目标规则 “${ruleName}” 不存在`);
  const trace: EvalTrace = { minMargin: Infinity, taken: [] };
  const ctx: EvalContext = { fields, rules, trace, depth: 0 };
  const value = evalExpr(entry.ast, entry.id, ctx);
  return { value, trace };
}

export function emptyTrace(): EvalTrace {
  return { minMargin: Infinity, taken: [] };
}

export type { Rule };
