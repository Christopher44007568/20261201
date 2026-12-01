import type { TimelineEvent } from './types';

export type EventMap = Record<string, TimelineEvent>;

/** 包含自身在内的全部祖先 ID（沿 parentIds 向上遍历 DAG）。 */
export function ancestorClosure(events: EventMap, startId: string): Set<string> {
  const result = new Set<string>();
  const stack = [startId];
  while (stack.length > 0) {
    const id = stack.pop() as string;
    if (result.has(id)) continue;
    const event = events[id];
    if (!event) continue;
    result.add(id);
    for (const parentId of event.parentIds) {
      if (!result.has(parentId)) stack.push(parentId);
    }
  }
  return result;
}

/** 多个起点的祖先并集。 */
export function reachableFromAny(events: EventMap, startIds: string[]): Set<string> {
  const result = new Set<string>();
  for (const id of startIds) {
    for (const ancestorId of ancestorClosure(events, id)) {
      result.add(ancestorId);
    }
  }
  return result;
}

/** a 是否为 b 的祖先（可达，不含相等）。 */
export function isAncestor(events: EventMap, a: string, b: string): boolean {
  if (a === b) return false;
  return ancestorClosure(events, b).has(a);
}

/**
 * 计算两个节点的合并基准（最近共同祖先）。
 * 共同祖先中“不被其它共同祖先包含”的节点即 LCA；存在多个时取序号最大者，保证结果确定。
 */
export function mergeBase(events: EventMap, aId: string, bId: string): string | undefined {
  const ancestorsA = ancestorClosure(events, aId);
  const common = [...ancestorsA].filter((id) => ancestorClosure(events, bId).has(id));
  if (common.length === 0) return undefined;
  const lca = common.filter(
    (id) => !common.some((other) => other !== id && isAncestor(events, id, other))
  );
  lca.sort((x, y) => (events[y]?.seq ?? 0) - (events[x]?.seq ?? 0));
  return lca[0];
}

/** 按 seq 升序返回事件数组。 */
export function sortedEvents(events: EventMap): TimelineEvent[] {
  return Object.values(events).sort((a, b) => a.seq - b.seq);
}

/** 分支在事件序列中的首次出现序号，用于稳定的泳道顺序。 */
export function branchOrder(
  events: EventMap,
  branchIds: string[]
): string[] {
  const firstSeen = new Map<string, number>();
  for (const event of sortedEvents(events)) {
    if (!firstSeen.has(event.branchId)) firstSeen.set(event.branchId, event.seq);
  }
  return [...branchIds].sort(
    (a, b) => (firstSeen.get(a) ?? Number.MAX_SAFE_INTEGER) -
      (firstSeen.get(b) ?? Number.MAX_SAFE_INTEGER)
  );
}
