import type { CandidateInstant, WallParts } from '../types';

/**
 * 纯浏览器实现的时区引擎：仅依赖 Intl.DateTimeFormat（ICU 全时区数据），
 * 不引入任何第三方时区库，运行期不发起网络请求。
 */

const tzFormatterCache = new Map<string, Intl.DateTimeFormat>();

function getTzFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = tzFormatterCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    tzFormatterCache.set(timeZone, fmt);
  }
  return fmt;
}

/** 给定 UTC 时刻，返回该 IANA 时区当时的 UTC 偏移（分钟）。 */
export function offsetAt(timeZone: string, utcMs: number): number {
  const dt = new Date(utcMs);
  const parts = getTzFormatter(timeZone).formatToParts(dt);
  const map: Partial<Record<string, number>> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value);
  }
  // hour12:false 在部分 ICU 版本下午夜返回 "24"
  const hour = map.hour === 24 ? 0 : (map.hour ?? 0);
  const asUtc = Date.UTC(
    map.year ?? 1970,
    (map.month ?? 1) - 1,
    map.day ?? 1,
    hour,
    map.minute ?? 0,
    map.second ?? 0,
  );
  return Math.round((asUtc - utcMs) / 60000);
}

/** 墙钟分量 -> 以 UTC 表达的毫秒（尚未应用任何时区偏移）。 */
export function wallToUtcMs(wall: WallParts): number {
  return Date.UTC(
    wall.year,
    wall.month - 1,
    wall.day,
    wall.hour,
    wall.minute,
    wall.second,
    wall.millisecond,
  );
}

export interface WallResolveResult {
  status: 'resolved' | 'ambiguous' | 'gap';
  candidates: CandidateInstant[];
}

/**
 * 将本地墙钟在指定 IANA 时区内解析为绝对时刻。
 * - resolved：唯一映射
 * - ambiguous：夏令时结束回拨，同一墙钟出现两次（fold）
 * - gap：夏令时开始前跳，墙钟不存在
 */
export function resolveWallInZone(wall: WallParts, timeZone: string): WallResolveResult {
  const wallUtcMs = wallToUtcMs(wall);
  const day = 86_400_000;
  // 在前一天到后一天的窗口内按小时采样，覆盖任何单次 DST 切换
  const probeOffsets = new Map<number, number>();
  for (let probe = wallUtcMs - day; probe <= wallUtcMs + day; probe += 3_600_000) {
    probeOffsets.set(probe, offsetAt(timeZone, probe));
  }
  const offsets = [...new Set(probeOffsets.values())].sort((a, b) => a - b);

  const candidates: CandidateInstant[] = [];
  for (const offset of offsets) {
    const instantMs = wallUtcMs - offset * 60_000;
    if (offsetAt(timeZone, instantMs) === offset) {
      candidates.push({
        absoluteMs: instantMs,
        offsetMinutes: offset,
        label: offsetLabel(offset),
      });
    }
  }

  if (candidates.length === 1) {
    return { status: 'resolved', candidates };
  }
  if (candidates.length >= 2) {
    const tagged = candidates.map((c, idx) => ({
      ...c,
      label:
        offsets.length > 1
          ? idx === 0
            ? `夏令时结束·第一次（偏移 ${formatOffset(c.offsetMinutes)}）`
            : `夏令时结束·回拨后第二次（偏移 ${formatOffset(c.offsetMinutes)}）`
          : c.label,
    }));
    return { status: 'ambiguous', candidates: tagged };
  }
  // 没有任何候选：墙钟落在 spring-forward 缺口中。
  const before = offsetAt(timeZone, wallUtcMs - day);
  const after = offsetAt(timeZone, wallUtcMs + day);
  return {
    status: 'gap',
    candidates: [
      {
        absoluteMs: wallUtcMs - before * 60_000,
        offsetMinutes: before,
        label: `按切换前偏移 ${formatOffset(before)}（墙钟实际不存在）`,
      },
      {
        absoluteMs: wallUtcMs - after * 60_000,
        offsetMinutes: after,
        label: `按切换后偏移 ${formatOffset(after)}（墙钟实际不存在）`,
      },
    ],
  };
}

export function formatOffset(offsetMinutes: number): string {
  const sign = offsetMinutes < 0 ? '-' : '+';
  const abs = Math.abs(offsetMinutes);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `UTC${sign}${hh}:${mm}`;
}

function offsetLabel(offset: number): string {
  return `偏移 ${formatOffset(offset)}`;
}

/** 解析 "YYYY-MM-DD[ T]HH:mm:ss(.sss)" 形式的本地墙钟，失败返回 null。 */
export function parseWallParts(text: string): WallParts | null {
  const m =
    /^\s*(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:[.,](\d{1,3}))?\s*$/.exec(
      text,
    );
  if (!m) return null;
  const [, y, mo, d, h, mi, s, ms] = m;
  const wall: WallParts = {
    year: Number(y),
    month: Number(mo),
    day: Number(d),
    hour: Number(h),
    minute: Number(mi),
    second: Number(s),
    millisecond: ms ? Number(ms.padEnd(3, '0')) : 0,
  };
  if (wall.month < 1 || wall.month > 12 || wall.day < 1 || wall.day > 31) return null;
  if (wall.hour > 23 || wall.minute > 59 || wall.second > 59) return null;
  return wall;
}

/**
 * 解析自带显式偏移/时区后缀的时间戳（如 2026-03-29T02:30:00+01:00、
 * 带 `Z` 的 UTC 时间）。此类记录的绝对时刻由数据本身确定，无需推断。
 */
export function parseExplicitOffsetTimestamp(
  text: string,
): { wall: WallParts; absoluteMs: number; offsetMinutes: number } | null {
  const m =
    /^\s*(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:[.,](\d{1,3}))?\s*(Z|[+-]\d{2}:?\d{2})\s*$/.exec(
      text,
    );
  if (!m) return null;
  const [, y, mo, d, h, mi, s, ms, suffix] = m;
  const wall: WallParts = {
    year: Number(y),
    month: Number(mo),
    day: Number(d),
    hour: Number(h),
    minute: Number(mi),
    second: Number(s),
    millisecond: ms ? Number(ms.padEnd(3, '0')) : 0,
  };
  let offsetMinutes = 0;
  if (suffix !== undefined && suffix !== 'Z') {
    const sm = /([+-])(\d{2}):?(\d{2})/.exec(suffix);
    if (!sm) return null;
    const sign = sm[1] === '-' ? -1 : 1;
    const offHours = Number(sm[2] ?? '0');
    const offMinutes = Number(sm[3] ?? '0');
    offsetMinutes = sign * (offHours * 60 + offMinutes);
  }
  const absoluteMs = wallToUtcMs(wall) - offsetMinutes * 60_000;
  return { wall, absoluteMs, offsetMinutes };
}

/** 将绝对时刻在指定时区（或 UTC）下格式化为可读字符串。 */
export function formatInstant(
  utcMs: number,
  timeZone: string = 'UTC',
  withOffset = true,
): string {
  const dt = new Date(utcMs);
  const fmt = new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const base = fmt.format(dt).replace(' ', 'T');
  if (!withOffset) return base;
  return `${base} ${formatOffset(timeZone === 'UTC' ? 0 : offsetAt(timeZone, utcMs))}`;
}

/** 按固定 UTC 偏移（分钟）格式化绝对时刻，用于不参与 DST 的固定偏移设备。 */
export function formatInstantFixedOffset(
  utcMs: number,
  offsetMinutes: number,
): string {
  const shifted = new Date(utcMs + offsetMinutes * 60_000);
  const fmt = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'UTC',
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return `${fmt.format(shifted).replace(' ', 'T')} ${formatOffset(offsetMinutes)}`;
}
