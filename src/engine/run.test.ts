import { describe, expect, it } from "vitest";
import { runChallenge } from "./run";
import type { Rule, Sample } from "./types";

const rule = (name: string, expression: string): Rule => ({
  id: `r-${name}`,
  name,
  expression,
});

const sample = (
  id: string,
  data: Record<string, unknown>,
  expectation: Sample["expectation"],
): Sample => ({ id, name: id, data: JSON.stringify(data), expectation });

const baseRules = (): Rule[] => [
  rule("main", "@折扣 <= 0.8 ? true : false"),
  rule("折扣", "vip == true ? 0.8 : 1"),
];

const baseSamples = (): Sample[] => [
  sample("s1", { vip: true }, "pass"),
  sample("s2", { vip: false }, "fail"),
];

describe("runChallenge 基本求值", () => {
  it("计算每个样例的符合状态", () => {
    const r = runChallenge(baseRules(), baseSamples(), "main", -1);
    expect(r.cycle).toBeNull();
    expect(r.sampleStatuses.get("s1")).toEqual({ kind: "match", outcome: "pass" });
    expect(r.sampleStatuses.get("s2")).toEqual({ kind: "match", outcome: "fail" });
  });

  it("期望与实际不符时标记 mismatch", () => {
    const samples = [sample("s1", { vip: true }, "fail")];
    const r = runChallenge(baseRules(), samples, "main", -1);
    expect(r.sampleStatuses.get("s1")).toEqual({
      kind: "mismatch",
      outcome: "pass",
    });
  });

  it("比较边距不超过 epsilon 时判定为边界", () => {
    const rules = [rule("main", "score >= 60")];
    const samples = [sample("b1", { score: 60 }, "boundary")];
    const r = runChallenge(rules, samples, "main", 0);
    expect(r.sampleStatuses.get("b1")).toEqual({
      kind: "match",
      outcome: "boundary",
    });
  });

  it("统计分支覆盖并列出未覆盖分支", () => {
    const rules = [rule("main", "age >= 18 ? 1 : 0")];
    const onlyAdults = [sample("a", { age: 30 }, "pass")];
    const r = runChallenge(rules, onlyAdults, "main", -1);
    expect(r.uncovered).toEqual([
      expect.objectContaining({ ruleName: "main", branch: "else" }),
    ]);
    const both = [
      sample("a", { age: 30 }, "pass"),
      sample("b", { age: 10 }, "pass"),
    ];
    const r2 = runChallenge(rules, both, "main", -1);
    expect(r2.uncovered).toEqual([]);
  });
});

describe("验收：循环依赖停止与恢复", () => {
  it("写入循环依赖后测试停止并指出规则", () => {
    const rules = baseRules();
    // 故意制造循环：折扣 依赖 主规则
    rules[1] = rule("折扣", "vip == true ? 0.8 : (@main ? 0.9 : 1)");
    rules[0] = rule("main", "@折扣 <= 0.8 ? true : false");
    const r = runChallenge(rules, baseSamples(), "main", -1);

    expect(r.cycle).not.toBeNull();
    expect(r.cycle!.members).toEqual(new Set(["main", "折扣"]));
    // 指出具体规则
    const cyclicIssues = r.ruleIssues.filter((i) => i.cyclic);
    expect(cyclicIssues.map((i) => i.ruleName).sort()).toEqual(["main", "折扣"]);
    expect(cyclicIssues[0].message).toContain("循环依赖");
    // 所有样例停止计算，状态为错误
    for (const s of baseSamples()) {
      const st = r.sampleStatuses.get(s.id);
      expect(st?.kind).toBe("error");
    }
  });

  it("修复循环后所有样例状态重新计算", () => {
    const broken = baseRules();
    broken[1] = rule("折扣", "vip == true ? 0.8 : (@main ? 0.9 : 1)");
    const r1 = runChallenge(broken, baseSamples(), "main", -1);
    expect(r1.cycle).not.toBeNull();

    // 修复：去掉对 main 的引用
    const fixed = baseRules();
    const r2 = runChallenge(fixed, baseSamples(), "main", -1);
    expect(r2.cycle).toBeNull();
    expect(r2.ruleIssues).toEqual([]);
    expect(r2.sampleStatuses.get("s1")?.kind).toBe("match");
    expect(r2.sampleStatuses.get("s2")?.kind).toBe("match");
  });

  it("间接依赖循环的规则被标记为受影响", () => {
    const rules = [
      rule("a", "@b + 1"),
      rule("b", "@a + 1"),
      rule("c", "@a * 2"),
      rule("main", "x > 0"),
    ];
    const r = runChallenge(rules, [sample("s", { x: 1 }, "pass")], "main", -1);
    expect(r.cycle).not.toBeNull();
    const names = r.ruleIssues.map((i) => i.ruleName).sort();
    expect(names).toEqual(["a", "b", "c"]);
    // 未受影响的 main 仍可正常计算
    expect(r.sampleStatuses.get("s")?.kind).toBe("match");
  });
});
