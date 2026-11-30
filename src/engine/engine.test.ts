import { describe, expect, it } from "vitest";
import { tokenize } from "./tokenizer";
import { parse, extractRuleRefs } from "./parser";
import { findCycle } from "./deps";
import { evaluateRule } from "./evaluator";
import type { Rule } from "./types";

describe("tokenizer", () => {
  it("识别数字、字符串、字段、规则引用与运算符", () => {
    const tokens = tokenize(`age >= 18 and @vip ? "a" : 'b'`);
    const types = tokens.map((t) => t.type);
    expect(types).toEqual([
      "ident", "op", "number", "op", "ruleRef",
      "question", "string", "colon", "string", "eof",
    ]);
  });

  it("对非法字符报错", () => {
    expect(() => tokenize("a # b")).toThrow(/无法识别的字符/);
  });
});

describe("parser", () => {
  it("解析优先级：乘法先于加法", () => {
    const { ast } = parse("1 + 2 * 3");
    expect(ast).toMatchObject({
      kind: "binary",
      op: "+",
      right: { kind: "binary", op: "*" },
    });
  });

  it("三元表达式分配条件节点 id", () => {
    const { ast, conds } = parse("a > 1 ? 10 : 20");
    expect(ast.kind).toBe("cond");
    expect(conds).toHaveLength(1);
  });

  it("提取规则引用", () => {
    expect(extractRuleRefs("@a + @b * 2")).toEqual(["a", "b"]);
  });

  it("语法错误时抛出位置信息", () => {
    expect(() => parse("a >")).toThrow(/位置/);
  });
});

describe("evaluator", () => {
  const rulesOf = (defs: Record<string, string>) => {
    const map = new Map<string, { id: string; ast: ReturnType<typeof parse>["ast"] }>();
    for (const [name, src] of Object.entries(defs)) {
      map.set(name, { id: name, ast: parse(src).ast });
    }
    return map;
  };

  it("计算字段表达式", () => {
    const rules = rulesOf({ main: "age >= 18 and score * 2 > 100" });
    expect(evaluateRule("main", { age: 20, score: 60 }, rules).value).toBe(true);
    expect(evaluateRule("main", { age: 17, score: 60 }, rules).value).toBe(false);
  });

  it("支持规则间引用", () => {
    const rules = rulesOf({
      main: "@base and @extra",
      base: "age >= 18",
      extra: "vip == true",
    });
    expect(evaluateRule("main", { age: 30, vip: true }, rules).value).toBe(true);
  });

  it("记录比较边距用于边界判定", () => {
    const rules = rulesOf({ main: "score >= 60" });
    const hit = evaluateRule("main", { score: 60 }, rules);
    expect(hit.trace.minMargin).toBe(0);
    const miss = evaluateRule("main", { score: 75 }, rules);
    expect(miss.trace.minMargin).toBe(15);
  });

  it("记录走过的条件分支", () => {
    const rules = rulesOf({ main: "age >= 18 ? 1 : 0" });
    const t1 = evaluateRule("main", { age: 20 }, rules);
    expect(t1.trace.taken).toEqual([{ ruleId: "main", condId: 1, branch: "then" }]);
    const t2 = evaluateRule("main", { age: 10 }, rules);
    expect(t2.trace.taken).toEqual([{ ruleId: "main", condId: 1, branch: "else" }]);
  });

  it("缺少字段时报错", () => {
    const rules = rulesOf({ main: "age > 1" });
    expect(() => evaluateRule("main", {}, rules)).toThrow(/缺少字段/);
  });
});

describe("findCycle", () => {
  const rule = (name: string, expression: string): Rule => ({
    id: name,
    name,
    expression,
  });

  it("无循环时返回 null", () => {
    expect(
      findCycle([rule("a", "@b + 1"), rule("b", "x > 1")]),
    ).toBeNull();
  });

  it("检测直接自引用", () => {
    const cycle = findCycle([rule("a", "@a + 1")]);
    expect(cycle?.path).toEqual(["a", "a"]);
    expect(cycle?.members.has("a")).toBe(true);
  });

  it("检测多规则循环并给出路径", () => {
    const cycle = findCycle([
      rule("a", "@b + 1"),
      rule("b", "@c + 1"),
      rule("c", "@a + 1"),
      rule("d", "x > 0"),
    ]);
    expect(cycle).not.toBeNull();
    expect(cycle!.members).toEqual(new Set(["a", "b", "c"]));
    expect(cycle!.path[0]).toBe(cycle!.path[cycle!.path.length - 1]);
  });
});
