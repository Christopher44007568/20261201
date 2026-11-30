import { describe, expect, it } from 'vitest';
import {
  formatInstant,
  offsetAt,
  parseExplicitOffsetTimestamp,
  parseWallParts,
  resolveWallInZone,
} from './timeEngine';

describe('offsetAt', () => {
  it('返回柏林冬令时与夏令时偏移', () => {
    // 2026-01-15T12:00:00Z 冬令时 UTC+1
    expect(offsetAt('Europe/Berlin', Date.UTC(2026, 0, 15, 12))).toBe(60);
    // 2026-07-15T12:00:00Z 夏令时 UTC+2
    expect(offsetAt('Europe/Berlin', Date.UTC(2026, 6, 15, 12))).toBe(120);
  });

  it('上海全年固定 UTC+8（无夏令时）', () => {
    expect(offsetAt('Asia/Shanghai', Date.UTC(2026, 0, 15, 12))).toBe(480);
    expect(offsetAt('Asia/Shanghai', Date.UTC(2026, 6, 15, 12))).toBe(480);
  });
});

describe('resolveWallInZone', () => {
  it('识别普通时刻为唯一映射', () => {
    const wall = {
      year: 2026,
      month: 6,
      day: 1,
      hour: 12,
      minute: 0,
      second: 0,
      millisecond: 0,
    };
    const result = resolveWallInZone(wall, 'Europe/Berlin');
    expect(result.status).toBe('resolved');
    expect(result.candidates).toHaveLength(1);
    const only = result.candidates[0];
    if (!only) throw new Error('应存在唯一候选');
    // 12:00 夏令时 UTC+2 -> 10:00Z
    expect(only.absoluteMs).toBe(Date.UTC(2026, 5, 1, 10));
  });

  it('识别柏林 2026-03-29 春令前跳缺口（02:15 不存在）', () => {
    const wall = {
      year: 2026,
      month: 3,
      day: 29,
      hour: 2,
      minute: 15,
      second: 0,
      millisecond: 0,
    };
    const result = resolveWallInZone(wall, 'Europe/Berlin');
    expect(result.status).toBe('gap');
    expect(result.candidates).toHaveLength(2);
  });

  it('识别柏林 2026-10-25 回拨歧义（02:15 出现两次）', () => {
    const wall = {
      year: 2026,
      month: 10,
      day: 25,
      hour: 2,
      minute: 15,
      second: 0,
      millisecond: 0,
    };
    const result = resolveWallInZone(wall, 'Europe/Berlin');
    expect(result.status).toBe('ambiguous');
    expect(result.candidates).toHaveLength(2);
    const offsets = result.candidates.map((c) => c.offsetMinutes).sort((a, b) => a - b);
    expect(offsets).toEqual([60, 120]);
    // 两个候选相差正好一小时
    const first = result.candidates[0];
    const second = result.candidates[1];
    if (!first || !second) throw new Error('歧义记录应有两个候选');
    const diff = Math.abs(
      first.absoluteMs - second.absoluteMs,
    );
    expect(diff).toBe(3_600_000);
  });

  it('识别纽约 2026-11-01 回拨歧义（美东第二次边界）', () => {
    const wall = {
      year: 2026,
      month: 11,
      day: 1,
      hour: 1,
      minute: 45,
      second: 0,
      millisecond: 0,
    };
    const result = resolveWallInZone(wall, 'America/New_York');
    expect(result.status).toBe('ambiguous');
    const offsets = result.candidates.map((c) => c.offsetMinutes).sort((a, b) => a - b);
    expect(offsets).toEqual([-300, -240]);
  });

  it('识别悉尼 2026-04-05 南半球回拨歧义', () => {
    const wall = {
      year: 2026,
      month: 4,
      day: 5,
      hour: 2,
      minute: 30,
      second: 0,
      millisecond: 0,
    };
    const result = resolveWallInZone(wall, 'Australia/Sydney');
    expect(result.status).toBe('ambiguous');
    expect(result.candidates.length).toBeGreaterThanOrEqual(2);
  });
});

describe('parseWallParts', () => {
  it('解析标准与带毫秒的时间戳', () => {
    expect(parseWallParts('2026-03-29T02:15:00')).toMatchObject({
      year: 2026,
      month: 3,
      day: 29,
      hour: 2,
      minute: 15,
    });
    expect(parseWallParts('2026-03-29 02:15:00.123')?.millisecond).toBe(123);
  });

  it('拒绝非法格式与越界分量', () => {
    expect(parseWallParts('not-a-timestamp')).toBeNull();
    expect(parseWallParts('2026-13-29T02:15:00')).toBeNull();
    expect(parseWallParts('2026-03-29T25:15:00')).toBeNull();
  });
});

describe('parseExplicitOffsetTimestamp', () => {
  it('解析带 Z 与显式偏移的时间戳为同一绝对时刻', () => {
    const z = parseExplicitOffsetTimestamp('2026-10-25T00:30:00Z');
    const plus2 = parseExplicitOffsetTimestamp('2026-10-25T02:30:00+02:00');
    expect(z?.absoluteMs).toBe(plus2?.absoluteMs);
    expect(plus2?.offsetMinutes).toBe(120);
  });

  it('不带后缀返回 null，交由推断流程处理', () => {
    expect(parseExplicitOffsetTimestamp('2026-10-25T02:30:00')).toBeNull();
  });
});

describe('formatInstant', () => {
  it('在 UTC 与上海之间切换展示同一绝对时刻', () => {
    const ms = Date.UTC(2026, 5, 1, 10, 0, 0);
    expect(formatInstant(ms, 'UTC')).toContain('2026-06-01T10:00:00');
    expect(formatInstant(ms, 'Asia/Shanghai')).toContain('2026-06-01T18:00:00');
  });
});
