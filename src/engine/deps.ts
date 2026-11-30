import type { Rule } from "./types";
import { extractRuleRefs } from "./parser";

export interface CycleInfo {
  /** 循环路径，如 ["A", "B", "A"] */
  path: string[];
  /** 处于循环中的规则名集合 */
  members: Set<string>;
}

/**
 * 在规则依赖图上做 DFS，找到第一个循环。
 * 依赖边：规则 A 的表达式中引用 @B，则 A -> B。
 */
export function findCycle(rules: Rule[]): CycleInfo | null {
  const byName = new Map<string, Rule>();
  for (const r of rules) {
    if (!byName.has(r.name)) byName.set(r.name, r);
  }
  const edges = new Map<string, string[]>();
  for (const r of rules) {
    const refs = extractRuleRefs(r.expression).filter((n) => byName.has(n));
    edges.set(r.name, refs);
  }

  const WHITE = 0;
  const GRAY = 1;
  const BLACK = 2;
  const color = new Map<string, number>();
  const stack: string[] = [];

  const visit = (name: string): CycleInfo | null => {
    color.set(name, GRAY);
    stack.push(name);
    for (const next of edges.get(name) ?? []) {
      const c = color.get(next) ?? WHITE;
      if (c === GRAY) {
        const start = stack.indexOf(next);
        const cyclePath = [...stack.slice(start), next];
        return { path: cyclePath, members: new Set(cyclePath.slice(0, -1)) };
      }
      if (c === WHITE) {
        const found = visit(next);
        if (found) return found;
      }
    }
    stack.pop();
    color.set(name, BLACK);
    return null;
  };

  for (const r of rules) {
    if ((color.get(r.name) ?? WHITE) === WHITE) {
      const found = visit(r.name);
      if (found) return found;
    }
  }
  return null;
}

/** 计算所有（传递地）依赖循环成员或引用未知规则的规则名 */
export function findTainted(rules: Rule[], badNames: Set<string>): Set<string> {
  const byName = new Map(rules.map((r) => [r.name, r] as const));
  const tainted = new Set<string>();
  let changed = true;
  const isBad = (name: string) => badNames.has(name) || !byName.has(name);
  while (changed) {
    changed = false;
    for (const r of rules) {
      if (tainted.has(r.name) || badNames.has(r.name)) continue;
      const refs = extractRuleRefs(r.expression);
      if (refs.some((n) => isBad(n) || tainted.has(n))) {
        tainted.add(r.name);
        changed = true;
      }
    }
  }
  return tainted;
}
