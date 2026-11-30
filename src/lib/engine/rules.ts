import type {
  Candidate,
  DataRecord,
  Evidence,
  GroupRule,
  GroupStats
} from './types';
import {
  activeSequence,
  nearestNeighbors,
  neighborInterpolation
} from './stats';

const ACTION_RANK = {
  exclude: 0,
  clip: 1,
  interpolate: 2,
  replace: 3,
  keep: 4
} as const;

export function rankCandidates(candidates: Candidate[]): Candidate[] {
  return [...candidates].sort(
    (a, b) => ACTION_RANK[a.action] - ACTION_RANK[b.action]
  );
}

function ruleEnabled(rule: GroupRule, id: Evidence['rule']): boolean {
  return rule.enabledRules.includes(id);
}

function keepCandidate(message: string): Candidate {
  return { action: 'keep', suggestedValue: null, sourceRule: 'status', reason: message };
}

/** 记录状态规则：非 active 记录只给状态证据，数值规则不再污染其证据链。 */
function evaluateStatus(record: DataRecord): Evidence[] {
  if (record.status === 'excluded') {
    return [
      {
        rule: 'status',
        severity: 'warning',
        message: `记录已标注为「排除」，不参与组统计与数值规则评估`,
        facts: { status: record.status },
        candidates: [
          {
            action: 'exclude',
            suggestedValue: null,
            sourceRule: 'status',
            reason: '维持排除状态，从分析样本中剔除'
          }
        ]
      }
    ];
  }
  if (record.status === 'archived') {
    return [
      {
        rule: 'status',
        severity: 'info',
        message: '记录已归档，建议保持原值不自动修复',
        facts: { status: record.status },
        candidates: [keepCandidate('归档记录保持原值')]
      }
    ];
  }
  if (record.status === 'draft') {
    return [
      {
        rule: 'status',
        severity: 'info',
        message: '记录为草稿状态，数值规则暂不适用，待确认后再评估',
        facts: { status: record.status },
        candidates: [keepCandidate('草稿记录待人工确认')]
      }
    ];
  }
  return [];
}

/** 空值规则：空值与真实零严格区分，空值优先插值，其次组中位数替换。 */
function evaluateMissing(
  record: DataRecord,
  rule: GroupRule,
  stats: GroupStats,
  sequence: readonly DataRecord[]
): Evidence[] {
  if (record.value !== null || !ruleEnabled(rule, 'missing')) return [];
  const candidates: Candidate[] = [];
  const { prev, next } = nearestNeighbors(sequence, record.id);
  const interpolated = neighborInterpolation(prev, next, record.seq);
  if (interpolated !== null) {
    candidates.push({
      action: 'interpolate',
      suggestedValue: interpolated,
      sourceRule: 'missing',
      reason: '基于相邻有效值线性插值填补空值'
    });
  }
  if (stats.median !== null) {
    candidates.push({
      action: 'replace',
      suggestedValue: stats.median,
      sourceRule: 'missing',
      reason: '以组内中位数替换空值'
    });
  }
  return [
    {
      rule: 'missing',
      severity: 'warning',
      message:
        candidates.length === 0
          ? '空值：无相邻有效值且组内无中位数，需人工处理，暂建议保持'
          : '空值：该记录为空（区别于真实零），可插值或替换',
      facts: {
        hasPrev: prev !== null,
        hasNext: next !== null,
        median: stats.median
      },
      candidates:
        candidates.length > 0 ? candidates : [keepCandidate('空值暂保持，等待人工处理')]
    }
  ];
}

/** 硬上下限规则：边界值（恰好相等）合法，越界给截断与插值两个互斥候选。 */
function evaluateLimit(
  record: DataRecord,
  rule: GroupRule,
  sequence: readonly DataRecord[]
): Evidence[] {
  if (record.value === null || !ruleEnabled(rule, 'limit')) return [];
  const { lowerLimit, upperLimit } = rule;
  let breached: 'lower' | 'upper' | null = null;
  if (lowerLimit !== null && record.value < lowerLimit) breached = 'lower';
  if (upperLimit !== null && record.value > upperLimit) breached = 'upper';
  if (!breached) return [];

  const bound = breached === 'lower' ? lowerLimit : upperLimit;
  const candidates: Candidate[] = [
    {
      action: 'clip',
      suggestedValue: bound,
      sourceRule: 'limit',
      reason: breached === 'lower' ? '截断到硬下限' : '截断到硬上限'
    }
  ];
  const { prev, next } = nearestNeighbors(sequence, record.id);
  const interpolated = neighborInterpolation(prev, next, record.seq);
  if (interpolated !== null) {
    candidates.push({
      action: 'interpolate',
      suggestedValue: interpolated,
      sourceRule: 'limit',
      reason: '越界值改用相邻序列插值'
    });
  }
  return [
    {
      rule: 'limit',
      severity: 'critical',
      message:
        breached === 'lower'
          ? `值 ${record.value} 低于硬下限 ${lowerLimit}`
          : `值 ${record.value} 高于硬上限 ${upperLimit}`,
      facts: {
        breached,
        value: record.value,
        lowerLimit,
        upperLimit
      },
      candidates
    }
  ];
}

/** 分位数区间规则：严格超出分位边界才告警；整列为零时让位。 */
function evaluateQuantile(
  record: DataRecord,
  rule: GroupRule,
  stats: GroupStats
): Evidence[] {
  if (
    record.value === null ||
    !ruleEnabled(rule, 'quantile') ||
    stats.allZero ||
    stats.count < 3
  ) {
    return [];
  }
  const { lowerQuantileValue, upperQuantileValue } = stats;
  if (lowerQuantileValue === null || upperQuantileValue === null) return [];
  let side: 'lower' | 'upper' | null = null;
  if (record.value < lowerQuantileValue) side = 'lower';
  if (record.value > upperQuantileValue) side = 'upper';
  if (!side) return [];
  const boundary = side === 'lower' ? lowerQuantileValue : upperQuantileValue;
  return [
    {
      rule: 'quantile',
      severity: 'warning',
      message: `值 ${record.value} 落在分位数区间 [${lowerQuantileValue}, ${upperQuantileValue}] 之外`,
      facts: {
        side,
        value: record.value,
        lowerQuantile: rule.lowerQuantile,
        upperQuantile: rule.upperQuantile,
        lowerQuantileValue,
        upperQuantileValue
      },
      candidates: [
        {
          action: 'replace',
          suggestedValue: boundary,
          sourceRule: 'quantile',
          reason: '替换为最近的分位数边界值'
        }
      ]
    }
  ];
}

/** 相邻序列规则：与相邻有效值均值偏离超过 neighborSigma 倍组标准差。 */
function evaluateNeighbor(
  record: DataRecord,
  rule: GroupRule,
  stats: GroupStats,
  sequence: readonly DataRecord[]
): Evidence[] {
  if (
    record.value === null ||
    !ruleEnabled(rule, 'neighbor') ||
    stats.allZero
  ) {
    return [];
  }
  const { prev, next } = nearestNeighbors(sequence, record.id);
  const neighborValues = [prev?.value, next?.value].filter(
    (value): value is number => value !== null && value !== undefined
  );
  if (neighborValues.length === 0) return [];
  const neighborMean =
    neighborValues.reduce((sum, value) => sum + value, 0) / neighborValues.length;
  const groupStd = stats.std ?? 0;
  const threshold = rule.neighborSigma * groupStd;
  const deviation = Math.abs(record.value - neighborMean);
  if (deviation <= threshold) return [];

  const interpolated = neighborInterpolation(prev, next, record.seq);
  const candidates: Candidate[] = [];
  if (interpolated !== null) {
    candidates.push({
      action: 'interpolate',
      suggestedValue: interpolated,
      sourceRule: 'neighbor',
      reason: '偏离相邻序列，改用相邻值插值'
    });
  }
  return [
    {
      rule: 'neighbor',
      severity: 'warning',
      message: `值 ${record.value} 偏离相邻有效值均值 ${neighborMean}，偏差 ${deviation.toFixed(
        3
      )} 超过阈值 ${threshold.toFixed(3)}`,
      facts: {
        value: record.value,
        neighborMean,
        deviation,
        threshold,
        prevValue: prev?.value ?? null,
        nextValue: next?.value ?? null
      },
      candidates
    }
  ];
}

/** 分组上下文规则：组内 z 分数超阈值；零方差组不产生该证据。 */
function evaluateGroupContext(
  record: DataRecord,
  rule: GroupRule,
  stats: GroupStats
): Evidence[] {
  if (
    record.value === null ||
    !ruleEnabled(rule, 'group') ||
    stats.allZero ||
    stats.mean === null ||
    stats.std === null ||
    stats.std === 0
  ) {
    return [];
  }
  const zScore = Math.abs(record.value - stats.mean) / stats.std;
  if (zScore <= rule.zScoreThreshold) return [];
  return [
    {
      rule: 'group',
      severity: 'warning',
      message: `组内 z 分数 ${zScore.toFixed(3)} 超过阈值 ${rule.zScoreThreshold}（均值 ${stats.mean}，标准差 ${stats.std}）`,
      facts: {
        value: record.value,
        zScore,
        zScoreThreshold: rule.zScoreThreshold,
        mean: stats.mean,
        std: stats.std
      },
      candidates: [
        {
          action: 'replace',
          suggestedValue: stats.mean,
          sourceRule: 'group',
          reason: '以组均值替换分组离群值'
        }
      ]
    }
  ];
}

/** 整列为零规则：解释真实零的合法性，并抑制其他数值规则的误报。 */
function evaluateZeroColumn(
  record: DataRecord,
  rule: GroupRule,
  stats: GroupStats
): Evidence[] {
  if (!ruleEnabled(rule, 'zerocolumn') || !stats.allZero) return [];
  return [
    {
      rule: 'zerocolumn',
      severity: 'info',
      message:
        record.value === 0
          ? '整列为零：该真实零为合法观测值，分位数与相邻规则已让位'
          : '整列为零：组内仅含零与空值，空值按空值规则处理',
      facts: { allZero: true, value: record.value },
      candidates:
        record.value === 0 ? [keepCandidate('真实零保持不变')] : []
    }
  ];
}

/** 汇总单条记录的全部证据；非 active 记录仅保留状态证据。 */
export function evaluateRecord(
  record: DataRecord,
  rule: GroupRule,
  stats: GroupStats,
  allRecords: readonly DataRecord[]
): Evidence[] {
  const statusEvidence = evaluateStatus(record);
  if (statusEvidence.length > 0) return statusEvidence;

  const sequence = activeSequence(allRecords, record.group);
  return [
    ...evaluateMissing(record, rule, stats, sequence),
    ...evaluateZeroColumn(record, rule, stats),
    ...evaluateLimit(record, rule, sequence),
    ...evaluateQuantile(record, rule, stats),
    ...evaluateNeighbor(record, rule, stats, sequence),
    ...evaluateGroupContext(record, rule, stats)
  ];
}
