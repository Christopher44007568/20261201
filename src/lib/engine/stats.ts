import type { DataRecord, GroupStats, GroupRule } from './types';

/**
 * 线性插值分位数（与 numpy 默认 'linear' 方法一致）。
 * 空数组返回 null，单元素返回该元素。
 */
export function quantile(sortedAsc: readonly number[], q: number): number | null {
  if (sortedAsc.length === 0) return null;
  if (sortedAsc.length === 1) return sortedAsc[0];
  const position = (sortedAsc.length - 1) * q;
  const lowerIndex = Math.floor(position);
  const upperIndex = Math.ceil(position);
  if (lowerIndex === upperIndex) return sortedAsc[lowerIndex];
  const fraction = position - lowerIndex;
  return sortedAsc[lowerIndex] * (1 - fraction) + sortedAsc[upperIndex] * fraction;
}

function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** 总体标准差（除以 N）；样本不足或零方差时返回 0。 */
function stdDev(values: readonly number[], meanValue: number | null): number {
  if (values.length === 0 || meanValue === null) return 0;
  const variance =
    values.reduce((sum, value) => sum + (value - meanValue) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

/**
 * 计算单个组的统计量。
 * 参与统计的仅为 active 且 value 非空的记录；
 * draft/archived/excluded 记录不污染组分布，但仍会被独立评估。
 * 真实零（0）是合法观测值，正常参与统计；
 * 整列为零（或空）时 allZero=true，分位数规则自动让位避免零方差误报。
 */
export function computeGroupStats(
  group: string,
  records: readonly DataRecord[],
  rule: GroupRule
): GroupStats {
  const members = records
    .filter((record) => record.group === group)
    .sort((a, b) => a.seq - b.seq);

  const active = members.filter((record) => record.status === 'active');
  const numericValues = active
    .map((record) => record.value)
    .filter((value): value is number => value !== null);
  const sorted = [...numericValues].sort((a, b) => a - b);

  const allZero =
    members.length > 0 &&
    members.every((record) => record.value === null || record.value === 0);

  const groupMean = mean(sorted);

  return {
    group,
    count: sorted.length,
    mean: groupMean,
    std: stdDev(sorted, groupMean),
    median: quantile(sorted, 0.5),
    lowerQuantileValue: quantile(sorted, rule.lowerQuantile),
    upperQuantileValue: quantile(sorted, rule.upperQuantile),
    allZero,
    memberIds: active.map((record) => record.id)
  };
}

/** 按 seq 排序的组内活动记录，供相邻序列规则使用。 */
export function activeSequence(records: readonly DataRecord[], group: string): DataRecord[] {
  return records
    .filter((record) => record.group === group && record.status === 'active')
    .sort((a, b) => a.seq - b.seq);
}

/** 找到序列中某记录前后最近的非空活动记录。 */
export function nearestNeighbors(
  sequence: readonly DataRecord[],
  recordId: string
): { prev: DataRecord | null; next: DataRecord | null } {
  const index = sequence.findIndex((record) => record.id === recordId);
  if (index === -1) return { prev: null, next: null };
  let prev: DataRecord | null = null;
  for (let i = index - 1; i >= 0; i -= 1) {
    if (sequence[i].value !== null) {
      prev = sequence[i];
      break;
    }
  }
  let next: DataRecord | null = null;
  for (let i = index + 1; i < sequence.length; i += 1) {
    if (sequence[i].value !== null) {
      next = sequence[i];
      break;
    }
  }
  return { prev, next };
}

/**
 * 基于相邻有效值的线性插值。
 * 两侧都存在：按 seq 距离线性插值；
 * 仅一侧存在：退化为该侧值（替换候选）；
 * 都不存在：返回 null（无法插值）。
 */
export function neighborInterpolation(
  prev: DataRecord | null,
  next: DataRecord | null,
  targetSeq: number
): number | null {
  if (prev && next && prev.value !== null && next.value !== null) {
    const span = next.seq - prev.seq;
    if (span === 0) return (prev.value + next.value) / 2;
    const ratio = (targetSeq - prev.seq) / span;
    return prev.value + (next.value - prev.value) * ratio;
  }
  if (prev && prev.value !== null) return prev.value;
  if (next && next.value !== null) return next.value;
  return null;
}
