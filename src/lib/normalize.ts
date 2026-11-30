import { inferZone, DEFAULT_CONFIG } from './inference';
import {
  parseExplicitOffsetTimestamp,
  parseWallParts,
  resolveWallInZone,
} from './timeEngine';
import { pickField } from './parsers';
import type {
  CorrectionEntry,
  DataSourceConfig,
  ImportSource,
  LogRecord,
  ResolveStatus,
} from '../types';

const FIELD = {
  eventId: ['event_id', 'eventId', 'id', '事件id', '事件编号'],
  deviceId: ['device_id', 'deviceId', 'sn', '设备id', '设备编号'],
  profile: ['device_profile', 'deviceProfile', 'profile', 'model', '设备型号', '型号'],
  region: ['region', 'zone', 'area', '区域', '地区'],
  time: ['timestamp', 'time', 'event_time', 'eventTime', 'ts', '时间', '时间戳'],
};

let seq = 0;

export function normalizeRows(
  rows: Record<string, string>[],
  source: ImportSource,
  config: DataSourceConfig = DEFAULT_CONFIG,
): LogRecord[] {
  return rows.map((raw, rowIndex) =>
    buildRecord(raw, source, rowIndex, config),
  );
}

function buildRecord(
  raw: Record<string, string>,
  source: ImportSource,
  rowIndex: number,
  config: DataSourceConfig,
): LogRecord {
  seq += 1;
  const id = `rec-${source.id}-${rowIndex + 1}-${seq}`;
  const eventId = pickField(raw, FIELD.eventId) || `${source.name}#${rowIndex + 1}`;
  const deviceId = pickField(raw, FIELD.deviceId);
  const deviceProfile = pickField(raw, FIELD.profile);
  const region = pickField(raw, FIELD.region);
  const wallTimeRaw = pickField(raw, FIELD.time);

  const base: LogRecord = {
    id,
    sourceId: source.id,
    sourceName: source.name,
    rowIndex,
    raw,
    eventId,
    deviceId,
    region,
    deviceProfile,
    wallTimeRaw,
    inferredZone: null,
    inferenceSource: 'none',
    inferenceNote: '',
    status: 'unresolved',
    issue: null,
    wall: null,
    absoluteMs: null,
    offsetMinutes: null,
    candidates: [],
    corrections: [],
  };

  if (!wallTimeRaw) {
    return { ...base, issue: '缺少时间戳字段' };
  }

  // 1) 时间戳自带显式偏移：绝对时刻由数据确定，无需推断。
  const explicit = parseExplicitOffsetTimestamp(wallTimeRaw);
  if (explicit) {
    return {
      ...base,
      wall: explicit.wall,
      inferredZone: null,
      inferenceSource: 'suffix',
      inferenceNote: `时间戳自带显式偏移，绝对时刻直接确定`,
      status: 'resolved',
      absoluteMs: explicit.absoluteMs,
      offsetMinutes: explicit.offsetMinutes,
      candidates: [
        {
          absoluteMs: explicit.absoluteMs,
          offsetMinutes: explicit.offsetMinutes,
          label: '显式偏移（数据自带）',
        },
      ],
    };
  }

  const wall = parseWallParts(wallTimeRaw);
  if (!wall) {
    return { ...base, issue: `无法解析的时间戳格式：「${wallTimeRaw}」` };
  }

  // 2) 依据设备配置与区域推断时区/固定偏移。
  const inference = inferZone(deviceProfile, region, config);
  const withInference: LogRecord = {
    ...base,
    wall,
    inferredZone: inference.zone,
    inferenceSource: inference.source,
    inferenceNote: inference.note,
  };

  if (inference.source === 'none') {
    // 无法推断：保留原值，绝不自动改写。
    return {
      ...withInference,
      status: 'unresolved',
      issue: inference.note,
    };
  }

  // 3a) 固定偏移设备：单一映射，不涉及 DST。
  if (inference.fixedOffset !== null) {
    const absoluteMs =
      Date.UTC(
        wall.year,
        wall.month - 1,
        wall.day,
        wall.hour,
        wall.minute,
        wall.second,
        wall.millisecond,
      ) -
      inference.fixedOffset * 60_000;
    return {
      ...withInference,
      status: 'resolved',
      absoluteMs,
      offsetMinutes: inference.fixedOffset,
      candidates: [
        {
          absoluteMs,
          offsetMinutes: inference.fixedOffset,
          label: '固定偏移（设备配置）',
        },
      ],
    };
  }

  // 3b) IANA 时区：检测 DST fold / gap。
  const result = resolveWallInZone(wall, inference.zone as string);
  if (result.status === 'resolved') {
    const only = result.candidates[0];
    if (!only) {
      return { ...withInference, status: 'unresolved', issue: '内部错误：解析未产生候选时刻' };
    }
    return {
      ...withInference,
      status: 'resolved',
      absoluteMs: only.absoluteMs,
      offsetMinutes: only.offsetMinutes,
      candidates: result.candidates,
    };
  }

  const status: ResolveStatus = result.status; // ambiguous | gap
  return {
    ...withInference,
    status,
    issue:
      status === 'ambiguous'
        ? '夏令时回拨歧义：同一本地时间出现两次，未自动选择'
        : '夏令时前跳缺口：该本地时间不存在，未自动改写',
    absoluteMs: null,
    offsetMinutes: null,
    candidates: result.candidates,
  };
}

/** 人工选择某个候选时刻（仅作用于单条或批量），返回不可变的新记录。 */
export function applyCandidate(
  record: LogRecord,
  candidateIndex: number,
  action: string,
): LogRecord {
  const candidate = record.candidates[candidateIndex];
  if (!candidate) return record;
  const entry: CorrectionEntry = {
    at: Date.now(),
    action,
    detail: `选定 ${candidate.label}`,
  };
  return {
    ...record,
    status: 'resolved',
    issue: null,
    absoluteMs: candidate.absoluteMs,
    offsetMinutes: candidate.offsetMinutes,
    corrections: [...record.corrections, entry],
  };
}

/** 人工指定 IANA 时区并重新解析（用于无法推断的记录）。 */
export function applyManualZone(
  record: LogRecord,
  zone: string,
): LogRecord {
  if (!record.wall) return record;
  const result = resolveWallInZone(record.wall, zone);
  const entry: CorrectionEntry = {
    at: Date.now(),
    action: '人工指定时区',
    detail: `指定 ${zone} 后${
      result.status === 'resolved' ? '唯一确定' : '仍存在 DST 问题，保持未改写'
    }`,
  };
  if (result.status !== 'resolved') {
    return {
      ...record,
      inferredZone: zone,
      inferenceSource: 'none',
      inferenceNote: `人工指定时区 ${zone}`,
      status: result.status,
      issue:
        result.status === 'ambiguous'
          ? '夏令时回拨歧义：同一本地时间出现两次，未自动选择'
          : '夏令时前跳缺口：该本地时间不存在，未自动改写',
      absoluteMs: null,
      offsetMinutes: null,
      candidates: result.candidates,
      corrections: [...record.corrections, entry],
    };
  }
  const only = result.candidates[0];
  if (!only) {
    return { ...record, status: 'unresolved', issue: '内部错误：解析未产生候选时刻' };
  }
  return {
    ...record,
    inferredZone: zone,
    inferenceSource: 'none',
    inferenceNote: `人工指定时区 ${zone}`,
    status: 'resolved',
    issue: null,
    absoluteMs: only.absoluteMs,
    offsetMinutes: only.offsetMinutes,
    candidates: result.candidates,
    corrections: [...record.corrections, entry],
  };
}
