import type {
  ActionKind,
  Candidate,
  DataRecord,
  Evidence,
  GroupRule,
  RecordAssessment,
  RuleId
} from './types';
import { computeGroupStats } from './stats';
import { evaluateRecord, rankCandidates } from './rules';

export const DEFAULT_RULE_IDS: RuleId[] = [
  'limit',
  'quantile',
  'neighbor',
  'group',
  'status',
  'missing',
  'zerocolumn'
];

export function defaultGroupRule(): GroupRule {
  return {
    lowerLimit: 0,
    upperLimit: 100,
    lowerQuantile: 0.05,
    upperQuantile: 0.95,
    zScoreThreshold: 2,
    neighborSigma: 2,
    enabledRules: [...DEFAULT_RULE_IDS]
  };
}

/** 合并证据中的候选：同动作且同建议值视为同一候选，来源规则全部保留在证据中并列。 */
export function mergeCandidates(evidences: Evidence[]): Candidate[] {
  const merged: Candidate[] = [];
  for (const evidence of evidences) {
    for (const candidate of evidence.candidates) {
      const duplicated = merged.some(
        (existing) =>
          existing.action === candidate.action &&
          existing.suggestedValue === candidate.suggestedValue
      );
      if (!duplicated) merged.push(candidate);
    }
  }
  return rankCandidates(merged);
}

/** 冲突定义：存在两个及以上不同的非 keep 动作（如 clip 与 interpolate 并列）。 */
export function detectConflict(candidates: Candidate[]): boolean {
  const actionable = new Set(
    candidates.filter((candidate) => candidate.action !== 'keep').map((candidate) => candidate.action)
  );
  return actionable.size >= 2;
}

function chooseDefaultAction(candidates: Candidate[], hasConflict: boolean): ActionKind {
  if (candidates.length === 0) return 'keep';
  if (hasConflict) return candidates[0].action;
  return candidates[0].action;
}

export class AdvisorEngine {
  private records: DataRecord[];
  private rules = new Map<string, GroupRule>();
  private assessments = new Map<string, RecordAssessment>();
  private statsCache = new Map<string, ReturnType<typeof computeGroupStats>>();
  private version = 0;

  constructor(records: DataRecord[], ruleOverrides: Record<string, GroupRule> = {}) {
    this.records = records.map((record) => ({ ...record }));
    for (const [group, rule] of Object.entries(ruleOverrides)) {
      this.rules.set(group, rule);
    }
    this.recomputeAll();
  }

  getRecords(): DataRecord[] {
    return this.records.map((record) => ({ ...record }));
  }

  getGroups(): string[] {
    return [...new Set(this.records.map((record) => record.group))].sort();
  }

  getRule(group: string): GroupRule {
    const rule = this.rules.get(group);
    return rule ? { ...rule, enabledRules: [...rule.enabledRules] } : defaultGroupRule();
  }

  getAllRules(): Record<string, GroupRule> {
    const result: Record<string, GroupRule> = {};
    for (const group of this.getGroups()) {
      result[group] = this.getRule(group);
    }
    return result;
  }

  getStats(group: string) {
    if (!this.statsCache.has(group)) {
      this.statsCache.set(group, computeGroupStats(group, this.records, this.getRule(group)));
    }
    return this.statsCache.get(group)!;
  }

  getAllStats() {
    const result: Record<string, ReturnType<typeof computeGroupStats>> = {};
    for (const group of this.getGroups()) result[group] = this.getStats(group);
    return result;
  }

  getAssessment(recordId: string): RecordAssessment | undefined {
    return this.assessments.get(recordId);
  }

  getAllAssessments(): RecordAssessment[] {
    return this.records.map((record) => this.assessments.get(record.id)!).filter(Boolean);
  }

  getVersion(): number {
    return this.version;
  }

  /**
   * 按组更新阈值，只重算该组记录；
   * 返回受影响的记录 id 列表，供 UI 精确高亮与核验。
   */
  updateGroupRule(group: string, rule: GroupRule): string[] {
    this.rules.set(group, { ...rule, enabledRules: [...rule.enabledRules] });
    this.statsCache.delete(group);
    return this.recomputeGroup(group);
  }

  /** 数据或状态变更后重算：只刷新给定记录所在组。 */
  invalidateRecords(recordIds: string[]): string[] {
    const groups = new Set(
      recordIds
        .map((id) => this.records.find((record) => record.id === id)?.group)
        .filter((group): group is string => Boolean(group))
    );
    const affected: string[] = [];
    for (const group of groups) {
      this.statsCache.delete(group);
      affected.push(...this.recomputeGroup(group));
    }
    return affected;
  }

  replaceRecord(updated: DataRecord): string[] {
    const index = this.records.findIndex((record) => record.id === updated.id);
    if (index === -1) return [];
    const previousGroup = this.records[index].group;
    this.records[index] = { ...updated };
    this.statsCache.delete(previousGroup);
    const affected = [...this.recomputeGroup(previousGroup)];
    if (updated.group !== previousGroup) {
      this.statsCache.delete(updated.group);
      affected.push(...this.recomputeGroup(updated.group));
    }
    return [...new Set(affected)];
  }

  recomputeAll(): string[] {
    this.version += 1;
    this.statsCache.clear();
    this.assessments.clear();
    const affected: string[] = [];
    for (const group of this.getGroups()) {
      affected.push(...this.recomputeGroup(group, false));
    }
    return affected;
  }

  private recomputeGroup(group: string, bumpVersion = true): string[] {
    if (bumpVersion) this.version += 1;
    const rule = this.getRule(group);
    const stats = this.getStats(group);
    const groupRecords = this.records.filter((record) => record.group === group);
    const affected: string[] = [];
    for (const record of groupRecords) {
      const evidences = evaluateRecord(record, rule, stats, this.records);
      const candidates = mergeCandidates(evidences);
      const hasConflict = detectConflict(candidates);
      this.assessments.set(record.id, {
        recordId: record.id,
        group,
        evidences,
        candidates,
        hasConflict,
        defaultAction: chooseDefaultAction(candidates, hasConflict),
        version: this.version
      });
      affected.push(record.id);
    }
    return affected;
  }
}
