import { normalize } from './normalize';
import type { TargetField, Vocab } from './types';

export interface AliasPath {
  from: string;
  to: string;
  via: string[];
}

export interface AliasCycle {
  nodes: string[];
}

/**
 * 别名图:节点为归一化后的名称/别名/词表词。
 * 边来自目标字段 name<->aliases、词表同义词组、缩略词展开。
 * 支持传递闭包查询与循环检测。
 */
export class AliasGraph {
  private adj = new Map<string, Set<string>>();
  readonly cycles: AliasCycle[] = [];

  constructor(targets: TargetField[], vocab: Vocab) {
    for (const t of targets) {
      const name = normalize(t.name);
      for (const a of t.aliases) this.link(name, normalize(a));
    }
    for (const group of vocab.synonyms) {
      const words = group.map(normalize).filter(Boolean);
      for (let i = 0; i < words.length; i++) {
        for (let j = i + 1; j < words.length; j++) this.link(words[i], words[j]);
      }
    }
    for (const [abbr, full] of Object.entries(vocab.abbreviations)) {
      this.link(normalize(abbr), normalize(full));
    }
    this.cycles = this.findCycles();
  }

  private link(a: string, b: string) {
    if (!a || !b || a === b) return;
    if (!this.adj.has(a)) this.adj.set(a, new Set());
    if (!this.adj.has(b)) this.adj.set(b, new Set());
    this.adj.get(a)!.add(b);
    this.adj.get(b)!.add(a);
  }

  /** BFS 最短路径;不可达返回 null */
  path(from: string, to: string): AliasPath | null {
    const src = normalize(from);
    const dst = normalize(to);
    if (!src || !dst) return null;
    if (src === dst) return { from: src, to: dst, via: [] };
    const prev = new Map<string, string | null>([[src, null]]);
    const queue = [src];
    while (queue.length) {
      const cur = queue.shift()!;
      for (const next of this.adj.get(cur) ?? []) {
        if (prev.has(next)) continue;
        prev.set(next, cur);
        if (next === dst) {
          const chain: string[] = [];
          let n: string | null = next;
          while (n && n !== src) {
            chain.unshift(n);
            n = prev.get(n)!;
          }
          return { from: src, to: dst, via: chain.slice(0, -1) };
        }
        queue.push(next);
      }
    }
    return null;
  }

  reachable(from: string): Map<string, number> {
    const src = normalize(from);
    const dist = new Map<string, number>([[src, 0]]);
    const queue = [src];
    while (queue.length) {
      const cur = queue.shift()!;
      for (const next of this.adj.get(cur) ?? []) {
        if (dist.has(next)) continue;
        dist.set(next, dist.get(cur)! + 1);
        queue.push(next);
      }
    }
    return dist;
  }

  /** 检测无向图中的环(别名循环),每个环只报告一次 */
  private findCycles(): AliasCycle[] {
    const seen = new Set<string>();
    const cycles: AliasCycle[] = [];
    const reported = new Set<string>();
    for (const start of this.adj.keys()) {
      if (seen.has(start)) continue;
      const comp: string[] = [];
      const stack = [start];
      const compSet = new Set<string>();
      while (stack.length) {
        const n = stack.pop()!;
        if (compSet.has(n)) continue;
        compSet.add(n);
        comp.push(n);
        for (const m of this.adj.get(n) ?? []) if (!compSet.has(m)) stack.push(m);
      }
      comp.forEach((n) => seen.add(n));
      let edgeCount = 0;
      for (const n of comp) edgeCount += this.adj.get(n)!.size;
      edgeCount /= 2;
      if (edgeCount >= comp.length) {
        const cyclePath = this.extractCycle(comp);
        if (cyclePath) {
          const key = [...cyclePath].sort().join('|');
          if (!reported.has(key)) {
            reported.add(key);
            cycles.push({ nodes: cyclePath });
          }
        }
      }
    }
    return cycles;
  }

  private extractCycle(comp: string[]): string[] | null {
    const inComp = new Set(comp);
    const parent = new Map<string, string | null>();
    const visited = new Set<string>();
    const dfs = (node: string, par: string | null): string[] | null => {
      visited.add(node);
      parent.set(node, par);
      for (const next of this.adj.get(node) ?? []) {
        if (!inComp.has(next) || next === par) continue;
        if (visited.has(next)) {
          const path = [next];
          let cur: string | null = node;
          while (cur && cur !== next) {
            path.unshift(cur);
            cur = parent.get(cur)!;
          }
          return path;
        }
        const found = dfs(next, node);
        if (found) return found;
      }
      return null;
    };
    for (const n of comp) {
      if (!visited.has(n)) {
        const found = dfs(n, null);
        if (found) return found;
      }
    }
    return null;
  }
}
