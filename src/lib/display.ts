import type { LogRecord } from '../types';
import type { DisplayZoneMode } from '../state/store';
import { formatInstant, formatInstantFixedOffset } from './timeEngine';

/** 根据展示模式返回某条记录用于格式化的 IANA 时区。 */
export function displayZoneFor(
  record: LogRecord,
  mode: DisplayZoneMode,
  customZone: string,
): string {
  if (mode === 'utc') return 'UTC';
  if (mode === 'custom') return customZone;
  return record.inferredZone ?? 'UTC';
}

/** 按当前展示模式渲染某条已归一记录的绝对时间。 */
export function formatRecordTime(
  record: LogRecord,
  mode: DisplayZoneMode,
  customZone: string,
): string {
  if (record.absoluteMs === null) return '';
  if (
    mode === 'source' &&
    record.inferenceSource === 'profile-fixed' &&
    record.offsetMinutes !== null
  ) {
    return formatInstantFixedOffset(record.absoluteMs, record.offsetMinutes);
  }
  return formatInstant(record.absoluteMs, displayZoneFor(record, mode, customZone));
}

export const COMMON_ZONES = [
  'UTC',
  'Asia/Shanghai',
  'Asia/Singapore',
  'Europe/Berlin',
  'America/New_York',
  'Australia/Sydney',
];
