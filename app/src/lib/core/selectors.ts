import { ancestorClosure, sortedEvents, type EventMap } from './graph';
import type { EventFilter, EventType, TimelineEvent } from './types';

export const defaultFilter = (): EventFilter => ({
  types: new Set<EventType>(),
  branchIds: new Set<string>(),
  text: ''
});

function matchesText(event: TimelineEvent, text: string): boolean {
  if (!text) return true;
  const needle = text.trim().toLowerCase();
  const haystack = `${event.title} ${event.note ?? ''}`.toLowerCase();
  return haystack.includes(needle);
}

/** 应用类型 / 分支 / 关键词筛选；空集合表示“全部”。 */
export function applyFilter(
  events: EventMap,
  filter: EventFilter
): TimelineEvent[] {
  return sortedEvents(events).filter((event) => {
    if (filter.types.size > 0 && !filter.types.has(event.type)) return false;
    if (filter.branchIds.size > 0 && !filter.branchIds.has(event.branchId)) return false;
    return matchesText(event, filter.text);
  });
}

export interface IntervalResult {
  /** 区间内（可达）事件，按 seq 升序 */
  events: TimelineEvent[];
  /** 两个端点祖先闭包的并集，用于时间线高亮/弱化 */
  reachableIds: Set<string>;
  endpointIds: [string, string];
  /** 仅 A 可达、仅 B 可达、双方共同可达 */
  onlyA: Set<string>;
  onlyB: Set<string>;
  common: Set<string>;
}

/**
 * 跨分支区间比较：以两个事件为端点，只显示二者可达（祖先闭包并集）的事件。
 * 并集天然保证：任一分支上的不可达事件都不会出现。
 */
export function compareInterval(
  events: EventMap,
  endpointAId: string,
  endpointBId: string
): IntervalResult {
  const closureA = ancestorClosure(events, endpointAId);
  const closureB = ancestorClosure(events, endpointBId);
  const reachableIds = new Set<string>([...closureA, ...closureB]);

  const onlyA = new Set<string>();
  const onlyB = new Set<string>();
  const common = new Set<string>();
  for (const id of reachableIds) {
    if (closureA.has(id) && closureB.has(id)) common.add(id);
    else if (closureA.has(id)) onlyA.add(id);
    else onlyB.add(id);
  }

  const inInterval = sortedEvents(events).filter((event) => reachableIds.has(event.id));
  return {
    events: inInterval,
    reachableIds,
    endpointIds: [endpointAId, endpointBId],
    onlyA,
    onlyB,
    common
  };
}

export type ComparisonSide = 'onlyA' | 'onlyB' | 'common' | 'none';

/** 判断事件在比较视图中的归属侧。 */
export function sideOf(interval: IntervalResult, eventId: string): ComparisonSide {
  if (interval.common.has(eventId)) return 'common';
  if (interval.onlyA.has(eventId)) return 'onlyA';
  if (interval.onlyB.has(eventId)) return 'onlyB';
  return 'none';
}
