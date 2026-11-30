import type { DataRecord, GroupRule } from '../engine/types';

/**
 * 内置示例数据，刻意覆盖验收场景：
 * - A 组：边界值（0/100 合法）、越界值（-5/120，截断与插值冲突）、真实零
 * - B 组：整列为零（真实零合法，分位数/相邻规则让位）
 * - C 组：空值与真实零并存、分组离群、草稿/归档/排除状态
 */
export const sampleRecords: DataRecord[] = [
  // A 组：正常分布 + 边界与越界
  { id: 'a1', group: 'A组', seq: 1, value: 10, status: 'active' },
  { id: 'a2', group: 'A组', seq: 2, value: 12, status: 'active' },
  { id: 'a3', group: 'A组', seq: 3, value: 0, status: 'active' },
  { id: 'a4', group: 'A组', seq: 4, value: -5, status: 'active' },
  { id: 'a5', group: 'A组', seq: 5, value: 11, status: 'active' },
  { id: 'a6', group: 'A组', seq: 6, value: 13, status: 'active' },
  { id: 'a7', group: 'A组', seq: 7, value: 100, status: 'active' },
  { id: 'a8', group: 'A组', seq: 8, value: 120, status: 'active' },
  { id: 'a9', group: 'A组', seq: 9, value: 12, status: 'active' },

  // B 组：整列为零
  { id: 'b1', group: 'B组', seq: 1, value: 0, status: 'active' },
  { id: 'b2', group: 'B组', seq: 2, value: 0, status: 'active' },
  { id: 'b3', group: 'B组', seq: 3, value: 0, status: 'active' },
  { id: 'b4', group: 'B组', seq: 4, value: null, status: 'active' },

  // C 组：空值、离群与记录状态
  { id: 'c1', group: 'C组', seq: 1, value: 50, status: 'active' },
  { id: 'c2', group: 'C组', seq: 2, value: null, status: 'active' },
  { id: 'c3', group: 'C组', seq: 3, value: 52, status: 'active' },
  { id: 'c4', group: 'C组', seq: 4, value: 48, status: 'active' },
  { id: 'c5', group: 'C组', seq: 5, value: 95, status: 'active' },
  { id: 'c6', group: 'C组', seq: 6, value: 0, status: 'active' },
  { id: 'c7', group: 'C组', seq: 7, value: 51, status: 'draft' },
  { id: 'c8', group: 'C组', seq: 8, value: 49, status: 'archived' },
  { id: 'c9', group: 'C组', seq: 9, value: 50, status: 'excluded' }
];

export const sampleRules: Record<string, GroupRule> = {
  A组: {
    lowerLimit: 0,
    upperLimit: 100,
    lowerQuantile: 0.05,
    upperQuantile: 0.95,
    zScoreThreshold: 2,
    neighborSigma: 2,
    enabledRules: [
      'limit',
      'quantile',
      'neighbor',
      'group',
      'status',
      'missing',
      'zerocolumn'
    ]
  },
  B组: {
    lowerLimit: 0,
    upperLimit: 100,
    lowerQuantile: 0.05,
    upperQuantile: 0.95,
    zScoreThreshold: 2,
    neighborSigma: 2,
    enabledRules: [
      'limit',
      'quantile',
      'neighbor',
      'group',
      'status',
      'missing',
      'zerocolumn'
    ]
  },
  C组: {
    lowerLimit: 0,
    upperLimit: 100,
    lowerQuantile: 0.1,
    upperQuantile: 0.9,
    zScoreThreshold: 1.8,
    neighborSigma: 1.8,
    enabledRules: [
      'limit',
      'quantile',
      'neighbor',
      'group',
      'status',
      'missing',
      'zerocolumn'
    ]
  }
};
