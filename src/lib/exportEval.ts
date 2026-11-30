import type { CsvTable, KeyEvaluation } from './types';
import { toCsv } from './csv';

function pct(x: number): string {
  return (x * 100).toFixed(2) + '%';
}

function num(x: number): string {
  return Number.isInteger(x) ? String(x) : x.toFixed(4);
}

export function buildEvaluationCsv(
  evaluations: KeyEvaluation[],
  left: CsvTable,
  right: CsvTable,
  exportedAt: Date,
): string {
  const rows: string[][] = [];
  rows.push(['跨表关联键验证评估表（验证阶段未合并原始数据）']);
  rows.push(['导出时间', exportedAt.toISOString()]);
  rows.push(['左表文件', left.fileName, '左表行数', String(left.rows.length)]);
  rows.push(['右表文件', right.fileName, '右表行数', String(right.rows.length)]);
  rows.push([]);
  rows.push([
    '候选键名称',
    '候选键来源-左表文件',
    '候选键来源-左表列',
    '候选键来源-右表文件',
    '候选键来源-右表列',
    '左表总行数',
    '左表空键行数',
    '左表不同键数',
    '左表唯一率',
    '左表重复组数',
    '左表最大重复次数',
    '右表总行数',
    '右表空键行数',
    '右表不同键数',
    '右表唯一率',
    '右表重复组数',
    '右表最大重复次数',
    '匹配键数',
    '左表孤儿键数',
    '右表孤儿键数',
    '左表孤儿行数',
    '右表孤儿行数',
    '预计连接行数',
    '放大倍数(相对左表)',
    '放大倍数(相对右表)',
    '单键最大扇出',
    '多对多键数',
  ]);
  for (const ev of evaluations) {
    rows.push([
      ev.key.name,
      left.fileName,
      ev.key.leftColumns.join(' + '),
      right.fileName,
      ev.key.rightColumns.join(' + '),
      String(ev.left.rowCount),
      String(ev.left.nullKeyRows),
      String(ev.left.distinctKeys),
      pct(ev.left.uniquenessRate),
      String(ev.left.duplicateGroups),
      String(ev.left.maxMultiplicity),
      String(ev.right.rowCount),
      String(ev.right.nullKeyRows),
      String(ev.right.distinctKeys),
      pct(ev.right.uniquenessRate),
      String(ev.right.duplicateGroups),
      String(ev.right.maxMultiplicity),
      String(ev.join.matchedKeys),
      String(ev.join.leftOnlyKeys),
      String(ev.join.rightOnlyKeys),
      String(ev.join.leftOrphanRows),
      String(ev.join.rightOrphanRows),
      String(ev.join.estimatedJoinRows),
      num(ev.join.amplificationVsLeft),
      num(ev.join.amplificationVsRight),
      String(ev.join.maxPairFanout),
      String(ev.join.manyToManyKeys),
    ]);
  }
  return '﻿' + toCsv(rows);
}
