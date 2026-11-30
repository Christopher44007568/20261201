import type {
  BranchInfo,
  BranchKey,
  Expectation,
  Outcome,
  Rule,
  Sample,
  SampleStatus,
} from "./types";
import { EvalError } from "./types";
import { parse } from "./parser";
import { findCycle, findTainted, type CycleInfo } from "./deps";
import { evaluateRule } from "./evaluator";

export interface RuleIssue {
  ruleId: string;
  ruleName: string;
  message: string;
  /** 是否属于循环依赖 */
  cyclic: boolean;
}

export interface BranchCoverage extends BranchInfo {
  thenCount: number;
  elseCount: number;
}

export interface RunResult {
  cycle: CycleInfo | null;
  ruleIssues: RuleIssue[];
  sampleStatuses: Map<string, SampleStatus>;
  coverage: BranchCoverage[];
  /** 未覆盖任何样例的分支 */
  uncovered: { ruleId: string; ruleName: string; label: string; branch: "then" | "else" }[];
}

function branchKeyOf(k: BranchKey): string {
  return `${k.ruleId}#${k.condId}:${k.branch}`;
}

export function runChallenge(
  rules: Rule[],
  samples: Sample[],
  targetRuleName: string,
  boundaryEpsilon: number,
): RunResult {
  const ruleIssues: RuleIssue[] = [];
  const sampleStatuses = new Map<string, SampleStatus>();

  // 1. 循环检测：发现循环即停止相关计算
  const cycle = findCycle(rules);
  const cyclicNames = cycle ? cycle.members : new Set<string>();
  const tainted = cycle ? findTainted(rules, cyclicNames) : new Set<string>();

  for (const r of rules) {
    if (cyclicNames.has(r.name)) {
      ruleIssues.push({
        ruleId: r.id,
        ruleName: r.name,
        message: `规则 “${r.name}” 处于循环依赖中：${cycle!.path.join(" → ")}`,
        cyclic: true,
      });
    } else if (tainted.has(r.name)) {
      ruleIssues.push({
        ruleId: r.id,
        ruleName: r.name,
        message: `规则 “${r.name}” 依赖了循环中的规则，已跳过`,
        cyclic: true,
      });
    }
  }

  // 2. 解析可用规则
  const asts = new Map<string, { id: string; ast: ReturnType<typeof parse>["ast"] }>();
  const branchIndex: BranchCoverage[] = [];
  const ruleNameById = new Map<string, string>();
  for (const r of rules) {
    ruleNameById.set(r.id, r.name);
    if (cyclicNames.has(r.name) || tainted.has(r.name)) continue;
    if (!r.expression.trim()) {
      ruleIssues.push({
        ruleId: r.id,
        ruleName: r.name,
        message: "表达式为空",
        cyclic: false,
      });
      continue;
    }
    try {
      const { ast, conds } = parse(r.expression);
      asts.set(r.name, { id: r.id, ast });
      for (const c of conds) {
        branchIndex.push({
          ruleId: r.id,
          condId: c.id,
          label: c.label || `条件 ${c.id}`,
          thenCount: 0,
          elseCount: 0,
        });
      }
    } catch (e) {
      ruleIssues.push({
        ruleId: r.id,
        ruleName: r.name,
        message: e instanceof EvalError ? e.message : String(e),
        cyclic: false,
      });
    }
  }

  // 3. 逐样例求值
  const targetRule = rules.find((r) => r.name === targetRuleName);
  const takenBySample = new Map<string, BranchKey[]>();
  for (const s of samples) {
    const { status, taken } = evalSample(
      s,
      targetRule,
      asts,
      boundaryEpsilon,
      cycle,
    );
    sampleStatuses.set(s.id, status);
    takenBySample.set(s.id, taken);
  }

  // 4. 汇总分支覆盖
  const counts = new Map<string, number>();
  if (targetRule && asts.has(targetRule.name)) {
    for (const s of samples) {
      const taken = takenBySample.get(s.id) ?? [];
      for (const k of taken) {
        const key = branchKeyOf(k);
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
  }
  for (const b of branchIndex) {
    b.thenCount = counts.get(`${b.ruleId}#${b.condId}:then`) ?? 0;
    b.elseCount = counts.get(`${b.ruleId}#${b.condId}:else`) ?? 0;
  }
  const uncovered: RunResult["uncovered"] = [];
  for (const b of branchIndex) {
    const name = ruleNameById.get(b.ruleId) ?? b.ruleId;
    if (b.thenCount === 0)
      uncovered.push({ ruleId: b.ruleId, ruleName: name, label: b.label, branch: "then" });
    if (b.elseCount === 0)
      uncovered.push({ ruleId: b.ruleId, ruleName: name, label: b.label, branch: "else" });
  }

  return { cycle, ruleIssues, sampleStatuses, coverage: branchIndex, uncovered };
}

function evalSample(
  s: Sample,
  targetRule: Rule | undefined,
  asts: Map<string, { id: string; ast: ReturnType<typeof parse>["ast"] }>,
  boundaryEpsilon: number,
  cycle: CycleInfo | null,
): { status: SampleStatus; taken: BranchKey[] } {
  const err = (message: string) => ({
    status: { kind: "error", message } as SampleStatus,
    taken: [] as BranchKey[],
  });
  if (!targetRule) return err("未选择目标规则");
  if (!asts.has(targetRule.name)) {
    return err(
      cycle
        ? `目标规则受循环依赖影响，已停止计算`
        : "目标规则无法解析，已停止计算",
    );
  }
  let fields: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(s.data || "{}");
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed))
      return err("样例数据必须是 JSON 对象");
    fields = parsed as Record<string, unknown>;
  } catch {
    return err("样例数据不是合法 JSON");
  }
  try {
    const { value, trace } = evaluateRule(targetRule.name, fields, asts);
    const truthy = Boolean(value);
    let outcome: Outcome = truthy ? "pass" : "fail";
    if (trace.minMargin <= boundaryEpsilon) outcome = "boundary";
    const status: SampleStatus = outcomeMatches(outcome, s.expectation)
      ? { kind: "match", outcome }
      : { kind: "mismatch", outcome };
    return { status, taken: trace.taken };
  } catch (e) {
    return err(e instanceof EvalError ? e.message : String(e));
  }
}

function outcomeMatches(outcome: Outcome, expectation: Expectation): boolean {
  return outcome === expectation;
}
