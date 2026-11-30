import type {
  ChangeEvent,
  ChangeEventType,
  DivisionRecord,
  TransitionEdge,
} from './types';
import { normalizeName } from './name-normalize';

/**
 * 由历史快照 + 现行代码表自动推导变更事件。
 * 快照按 year 升序比较相邻版本；现行表作为最后一个版本参与比较。
 */
export function deriveEvents(
  history: DivisionRecord[],
  current: DivisionRecord[],
): ChangeEvent[] {
  const snapshots = groupByYear(history);
  const currentYear = current.length
    ? Math.max(...current.map((record) => record.year))
    : 0;
  snapshots.push({ year: currentYear, records: current });

  const events: ChangeEvent[] = [];
  for (let i = 1; i < snapshots.length; i++) {
    compareSnapshots(snapshots[i - 1], snapshots[i], events);
  }
  return events.sort((a, b) => a.year - b.year);
}

interface Snapshot {
  year: number;
  records: DivisionRecord[];
}

function groupByYear(records: DivisionRecord[]): Snapshot[] {
  const map = new Map<number, DivisionRecord[]>();
  for (const record of records) {
    const bucket = map.get(record.year);
    if (bucket) bucket.push(record);
    else map.set(record.year, [record]);
  }
  return [...map.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([year, bucket]) => ({ year, records: bucket }));
}

function compareSnapshots(prev: Snapshot, next: Snapshot, sink: ChangeEvent[]): void {
  const prevByCode = new Map(prev.records.map((record) => [record.code, record]));
  const nextByCode = new Map(next.records.map((record) => [record.code, record]));

  // 同代码：改名 / 上下级关系变化
  for (const [code, prevRecord] of prevByCode) {
    const nextRecord = nextByCode.get(code);
    if (!nextRecord) continue;
    if (prevRecord.name !== nextRecord.name) {
      sink.push(
        makeEvent(prev.year, prevRecord, nextRecord, 'rename',
          `快照 ${prev.year}→${next.year}：代码 ${code} 名称由「${prevRecord.name}」改为「${nextRecord.name}」`),
      );
    } else if (prevRecord.parentCode !== nextRecord.parentCode) {
      sink.push(
        makeEvent(prev.year, prevRecord, nextRecord, 'move',
          `快照 ${prev.year}→${next.year}：代码 ${code} 上级由 ${prevRecord.parentCode || '空'} 调整为 ${nextRecord.parentCode || '空'}`),
      );
    }
  }

  // 旧版本消失的代码：按核心地名在新版本中寻找唯一后继
  const gone = prev.records.filter((record) => !nextByCode.has(record.code));
  for (const oldRecord of gone) {
    const core = normalizeName(oldRecord.name);
    const successors = next.records.filter(
      (record) => normalizeName(record.name) === core,
    );
    if (successors.length === 1) {
      const successor = successors[0];
      const type: ChangeEventType =
        /区$/.test(successor.name) && !/区$/.test(oldRecord.name)
          ? 'restructure'
          : 'recode';
      sink.push(
        makeEvent(prev.year, oldRecord, successor, type,
          `快照 ${prev.year}→${next.year}：「${oldRecord.name}」(${oldRecord.code}) 调整为「${successor.name}」(${successor.code})`),
      );
    } else if (successors.length > 1) {
      for (const successor of successors) {
        sink.push(
          makeEvent(prev.year, oldRecord, successor, 'split',
            `快照 ${prev.year}→${next.year}：「${oldRecord.name}」(${oldRecord.code}) 拆分为多个同名核心区划，候选后继 ${successor.code}`),
        );
      }
    } else {
      sink.push({
        year: prev.year,
        oldCode: oldRecord.code,
        newCode: '',
        type: 'abolish',
        oldName: oldRecord.name,
        newName: '',
        reason: `快照 ${prev.year}→${next.year}：「${oldRecord.name}」(${oldRecord.code}) 废止且未发现同名后继`,
        source: 'auto',
      });
    }
  }
}

function makeEvent(
  year: number,
  oldRecord: DivisionRecord,
  newRecord: DivisionRecord,
  type: ChangeEventType,
  reason: string,
): ChangeEvent {
  return {
    year,
    oldCode: oldRecord.code,
    newCode: newRecord.code,
    type,
    oldName: oldRecord.name,
    newName: newRecord.name,
    reason,
    source: 'auto',
  };
}

/** 由事件（自动推导 + 手工事件表）构建去重后的变更边集合 */
export function buildEdges(events: ChangeEvent[]): TransitionEdge[] {
  const seen = new Set<string>();
  const edges: TransitionEdge[] = [];
  for (const event of events) {
    if (!event.newCode || event.oldCode === event.newCode) continue;
    const key = `${event.oldCode}->${event.newCode}@${event.year}`;
    if (seen.has(key)) continue;
    seen.add(key);
    edges.push({
      from: event.oldCode,
      to: event.newCode,
      year: event.year,
      type: event.type,
      reason: event.reason,
      source: event.source,
      oldName: event.oldName,
      newName: event.newName,
    });
  }
  return edges.sort((a, b) => a.year - b.year);
}
