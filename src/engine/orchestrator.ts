import { AliasGraph } from './aliasGraph';
import { AMBIGUITY_GAP, AUTO_THRESHOLD, candidatesFor, scoreCandidate, unitMismatch } from './matcher';
import { applyChain } from './transforms';
import type {
  Conflict,
  EngineInput,
  HeaderField,
  Mapping,
  SavedConfig,
  TargetField,
  TransformOp,
} from './types';

interface Decision {
  sources: string[];
  transforms: TransformOp[];
}

/**
 * 映射编排器:持有表头/目标/词表,维护映射与冲突。
 * 支持增量重算——上游字段变更时只重算受影响的映射。
 */
export class Orchestrator {
  headers: HeaderField[];
  targets: TargetField[];
  vocab: EngineInput['vocab'];
  private graph: AliasGraph;
  mappings = new Map<string, Mapping>();
  conflicts: Conflict[] = [];
  private decisions = new Map<string, Decision>();
  /** 重算轨迹(目标 id 顺序),用于增量行为的可解释与测试 */
  readonly recomputeLog: string[] = [];

  constructor(input: EngineInput) {
    this.headers = input.headers;
    this.targets = input.targets;
    this.vocab = input.vocab;
    this.graph = new AliasGraph(this.targets, this.vocab);
    this.recomputeTargets(this.targets.map((t) => t.id), true);
  }

  private computeMapping(target: TargetField): Mapping {
    const candidates = candidatesFor(target, this.headers, this.graph, this.vocab);
    const decision = this.decisions.get(target.id);
    const mapping: Mapping = {
      targetId: target.id,
      sources: [],
      candidates,
      transforms: decision?.transforms ?? this.defaultTransforms(target, candidates),
      status: 'unmapped',
    };
    if (decision) {
      mapping.sources = [...decision.sources];
      mapping.status = decision.sources.length ? 'manual' : 'unmapped';
    } else if (target.composite) {
      const parts = candidates.filter((c) => c.score >= AUTO_THRESHOLD);
      mapping.sources = parts.map((c) => c.headerId);
      mapping.status = parts.length ? 'auto' : 'unmapped';
    } else if (candidates.length) {
      const top = candidates[0];
      const second = candidates[1];
      if (top.score >= AUTO_THRESHOLD && (!second || second.score < top.score - AMBIGUITY_GAP)) {
        mapping.sources = [top.headerId];
        mapping.status = 'auto';
      } else if (second && second.score >= top.score - AMBIGUITY_GAP) {
        mapping.sources = [top.headerId];
        mapping.status = 'ambiguous';
      }
    }
    mapping.preview = this.preview(target, mapping);
    return mapping;
  }

  private defaultTransforms(
    target: TargetField,
    candidates: { headerId: string }[],
  ): TransformOp[] {
    const chain: TransformOp[] = [];
    const first = candidates[0];
    if (first) {
      const header = this.headers.find((h) => h.id === first.headerId);
      if (header) {
        const mm = unitMismatch(header, target, this.vocab);
        if (mm) chain.push({ kind: 'unit', from: mm.headerUnit, to: mm.targetUnit });
      }
    }
    if (target.type === 'number') chain.push({ kind: 'toNumber' });
    if (target.type === 'date') chain.push({ kind: 'toDate', format: 'YYYY-MM-DD' });
    return chain;
  }

  private preview(target: TargetField, mapping: Mapping): string | undefined {
    if (!mapping.sources.length) return undefined;
    const parts: string[] = [];
    for (const srcId of mapping.sources) {
      const header = this.headers.find((h) => h.id === srcId);
      const result = applyChain(header?.sample ?? '', mapping.transforms, this.vocab);
      parts.push(result.error ? `⚠ ${result.error}` : result.value);
    }
    return target.composite ? parts.join(target.composite.separator) : parts[0];
  }

  /** 重算指定目标的映射及其相关冲突;其余状态保持不变 */
  private recomputeTargets(ids: string[], full = false) {
    const unique = [...new Set(ids)];
    for (const id of unique) {
      const target = this.targets.find((t) => t.id === id);
      if (!target) continue;
      this.mappings.set(id, this.computeMapping(target));
      this.recomputeLog.push(id);
    }
    const dirty = new Set(unique);
    this.conflicts = this.conflicts.filter((c) => {
      if (c.kind === 'alias-cycle') return true; // 图级,仅全量重建
      if (c.kind === 'shared-source') return false; // 总是重算
      return !c.targetIds.some((t) => dirty.has(t));
    });
    this.detectConflicts(dirty, full);
  }

  private detectConflicts(dirty: Set<string>, full: boolean) {
    for (const id of dirty) {
      const target = this.targets.find((t) => t.id === id);
      const mapping = this.mappings.get(id);
      if (!target || !mapping) continue;
      if (mapping.status === 'ambiguous') {
        const tied = mapping.candidates.filter(
          (c) => c.score >= mapping.candidates[0].score - AMBIGUITY_GAP,
        );
        this.conflicts.push({
          id: `ambiguous:${id}`,
          kind: 'ambiguous-target',
          message: `目标「${target.name}」有 ${tied.length} 个分数接近的来源候选,需人工确认`,
          targetIds: [id],
          headerIds: tied.map((c) => c.headerId),
          resolved: false,
        });
      }
      for (const srcId of mapping.sources) {
        const header = this.headers.find((h) => h.id === srcId);
        if (!header) continue;
        const mm = unitMismatch(header, target, this.vocab);
        if (mm) {
          const hasFix = mapping.transforms.some((t) => t.kind === 'unit');
          this.conflicts.push({
            id: `unit:${id}:${srcId}`,
            kind: 'unit-mismatch',
            message: `「${header.path.join('/')}」单位 ${mm.headerUnit} 与目标「${target.name}」单位 ${mm.targetUnit} 不一致`,
            targetIds: [id],
            headerIds: [srcId],
            resolved: hasFix,
          });
        }
      }
    }
    const usage = new Map<string, string[]>();
    for (const m of this.mappings.values()) {
      if (m.status === 'unmapped') continue;
      for (const s of m.sources) {
        if (!usage.has(s)) usage.set(s, []);
        usage.get(s)!.push(m.targetId);
      }
    }
    for (const [headerId, targetIds] of [...usage.entries()].sort()) {
      if (targetIds.length > 1) {
        const header = this.headers.find((h) => h.id === headerId);
        this.conflicts.push({
          id: `shared:${headerId}`,
          kind: 'shared-source',
          message: `来源「${header?.path.join('/') ?? headerId}」被 ${targetIds.length} 个目标字段使用`,
          targetIds: [...targetIds].sort(),
          headerIds: [headerId],
          resolved: false,
        });
      }
    }
    if (full) {
      for (const cycle of this.graph.cycles) {
        this.conflicts.push({
          id: `cycle:${[...cycle.nodes].sort().join('|')}`,
          kind: 'alias-cycle',
          message: `检测到别名循环: ${cycle.nodes.join(' -> ')} -> ${cycle.nodes[0]}(环内名称视为等价)`,
          targetIds: [],
          headerIds: [],
          resolved: true,
        });
      }
    }
    this.conflicts.sort((a, b) => a.id.localeCompare(b.id));
  }

  /** 修改上游表头;返回受影响并重算的目标 id */
  updateHeader(id: string, path: string[], sample?: string): string[] {
    const header = this.headers.find((h) => h.id === id);
    if (!header) return [];
    const sampleChanged = sample !== undefined && sample !== header.sample;
    header.path = path;
    if (sample !== undefined) header.sample = sample;
    const affected: string[] = [];
    for (const target of this.targets) {
      const mapping = this.mappings.get(target.id)!;
      const oldCand = mapping.candidates.find((c) => c.headerId === id);
      const next = scoreCandidate(header, target, this.graph, this.vocab);
      const scoreChanged = (oldCand?.score ?? 0) !== (next?.score ?? 0);
      const isSource = mapping.sources.includes(id);
      if (scoreChanged || (isSource && sampleChanged)) affected.push(target.id);
    }
    if (affected.length) this.recomputeTargets(affected);
    return affected.sort();
  }

  /** 人工决策:指定来源与转换链 */
  decide(targetId: string, sources: string[], transforms?: TransformOp[]) {
    const existing = this.mappings.get(targetId);
    this.decisions.set(targetId, {
      sources,
      transforms: transforms ?? existing?.transforms ?? [],
    });
    this.recomputeTargets([targetId]);
  }

  setTransforms(targetId: string, transforms: TransformOp[]) {
    const m = this.mappings.get(targetId);
    this.decisions.set(targetId, { sources: m?.sources ?? [], transforms });
    this.recomputeTargets([targetId]);
  }

  resolveConflict(conflictId: string) {
    const c = this.conflicts.find((x) => x.id === conflictId);
    if (c) c.resolved = true;
  }

  coverage() {
    const mapped = this.targets.filter((t) => {
      const m = this.mappings.get(t.id);
      return m && m.status !== 'unmapped' && m.sources.length > 0;
    }).length;
    const total = this.targets.length;
    return { mapped, total, percent: total ? mapped / total : 0 };
  }

  serialize(): SavedConfig {
    const decisions: SavedConfig['decisions'] = {};
    for (const id of [...this.decisions.keys()].sort()) {
      const d = this.decisions.get(id)!;
      decisions[id] = { sources: [...d.sources], transforms: d.transforms };
    }
    return { version: 1, decisions };
  }

  /** 从保存的配置恢复:全量重算后按序回放决策 */
  static restore(input: EngineInput, config: SavedConfig): Orchestrator {
    const orch = new Orchestrator(input);
    for (const id of Object.keys(config.decisions).sort()) {
      const d = config.decisions[id];
      orch.decide(id, d.sources, d.transforms);
    }
    return orch;
  }

  /** 可比较的状态快照(覆盖率/冲突/转换结果) */
  snapshot() {
    const mappings: Record<string, unknown> = {};
    for (const id of [...this.mappings.keys()].sort()) {
      const m = this.mappings.get(id)!;
      mappings[id] = {
        sources: m.sources,
        status: m.status,
        transforms: m.transforms,
        preview: m.preview,
        candidates: m.candidates.map((c) => ({ headerId: c.headerId, score: c.score })),
      };
    }
    return {
      coverage: this.coverage(),
      conflicts: this.conflicts.map((c) => ({ ...c })),
      mappings,
    };
  }
}
