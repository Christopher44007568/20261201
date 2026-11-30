import { describe, expect, it } from 'vitest';
import { normalizeRows, applyCandidate, applyManualZone } from './normalize';
import type { ImportSource, LogRecord } from '../types';

function must<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('测试期望记录存在，但得到 undefined');
  return value;
}

const source: ImportSource = {
  id: 'src-test',
  name: 'test.csv',
  format: 'csv',
  recordCount: 0,
  importedAt: 0,
};

const row = (over: Record<string, string>) => ({
  event_id: 'E',
  device_id: 'D',
  device_profile: '',
  region: '',
  timestamp: '',
  ...over,
});

describe('normalizeRows 端到端', () => {
  it('柏林缺口记录标记 gap 且不产生绝对时刻', () => {
    const rec: LogRecord = must(normalizeRows(
      [row({ event_id: 'GAP', device_profile: 'SENSOR-EU', region: 'Berlin', timestamp: '2026-03-29T02:15:00' })],
      source,
    )[0]);
    expect(rec.status).toBe('gap');
    expect(rec.absoluteMs).toBeNull();
    expect(rec.candidates).toHaveLength(2);
    expect(rec.wallTimeRaw).toBe('2026-03-29T02:15:00');
  });

  it('柏林歧义记录标记 ambiguous，保留两个候选且不改写', () => {
    const rec = must(normalizeRows(
      [row({ event_id: 'AMB', device_profile: 'SENSOR-EU', region: 'Berlin', timestamp: '2026-10-25T02:15:00' })],
      source,
    )[0]);
    expect(rec.status).toBe('ambiguous');
    expect(rec.absoluteMs).toBeNull();
    expect(rec.candidates).toHaveLength(2);
  });

  it('人工选择候选后变为 resolved，原值与修正痕迹仍可追溯', () => {
    const rec = must(normalizeRows(
      [row({ event_id: 'AMB', device_profile: 'SENSOR-EU', region: 'Berlin', timestamp: '2026-10-25T02:15:00' })],
      source,
    )[0]);
    const fixed = applyCandidate(rec, 1, '单条候选修正');
    expect(fixed.status).toBe('resolved');
    const secondCandidate = rec.candidates[1];
    if (!secondCandidate) throw new Error('歧义记录应有第二候选');
    expect(fixed.absoluteMs).toBe(secondCandidate.absoluteMs);
    expect(fixed.wallTimeRaw).toBe(rec.wallTimeRaw);
    expect(fixed.raw.timestamp).toBe('2026-10-25T02:15:00');
    expect(fixed.corrections).toHaveLength(1);
    // 原对象不可变
    expect(rec.status).toBe('ambiguous');
  });

  it('固定偏移设备直接归一且不涉及 DST', () => {
    const rec = must(normalizeRows(
      [row({ event_id: 'FIX', device_profile: 'GW-FIXED', region: '上海', timestamp: '2026-03-29T02:30:00' })],
      source,
    )[0]);
    expect(rec.status).toBe('resolved');
    expect(rec.offsetMinutes).toBe(480);
    expect(rec.absoluteMs).toBe(Date.UTC(2026, 2, 28, 18, 30));
  });

  it('无法推断的记录保持 unresolved，绝不自动改写', () => {
    const rec = must(normalizeRows(
      [row({ event_id: 'UNK', device_profile: 'NOPE', region: '火星', timestamp: '2026-05-01T09:00:00' })],
      source,
    )[0]);
    expect(rec.status).toBe('unresolved');
    expect(rec.absoluteMs).toBeNull();
  });

  it('人工指定合法时区后可归一；坏时间戳保持 unresolved', () => {
    const rec = must(normalizeRows(
      [row({ event_id: 'UNK', device_profile: 'NOPE', region: '火星', timestamp: '2026-05-01T09:00:00' })],
      source,
    )[0]);
    const fixed = applyManualZone(rec, 'Asia/Shanghai');
    expect(fixed.status).toBe('resolved');
    expect(fixed.offsetMinutes).toBe(480);

    const bad = must(normalizeRows(
      [row({ event_id: 'BAD', device_profile: 'SENSOR-CN', region: '上海', timestamp: 'not-a-timestamp' })],
      source,
    )[0]);
    expect(bad.status).toBe('unresolved');
    expect(bad.issue).toContain('无法解析');
  });

  it('带显式偏移后缀的时间戳无需推断即确定绝对时刻', () => {
    const rec = must(normalizeRows(
      [row({ event_id: 'EXP', device_profile: 'UNKNOWN-X', region: 'Berlin', timestamp: '2026-10-25T02:30:00+02:00' })],
      source,
    )[0]);
    expect(rec.status).toBe('resolved');
    expect(rec.inferenceSource).toBe('suffix');
    expect(rec.absoluteMs).toBe(Date.UTC(2026, 9, 25, 0, 30));
  });
});
