import { branchOrder, sortedEvents, type EventMap } from './graph';
import type { Branch } from './types';

export const NODE_WIDTH = 220;
export const NODE_HEIGHT = 118;
export const ROW_GAP = 28;
export const LANE_GAP = 36;
export const PADDING = 32;

export interface LaidOutNode {
  id: string;
  x: number;
  y: number;
  row: number;
  laneIndex: number;
}

export interface LaidOutEdge {
  id: string;
  fromId: string;
  toId: string;
  path: string;
  /** 合并的第二父节点边，用于强调双向来源 */
  isMergeParent: boolean;
}

export interface GraphLayout {
  nodes: LaidOutNode[];
  nodeById: Map<string, LaidOutNode>;
  edges: LaidOutEdge[];
  laneByBranch: Map<string, number>;
  width: number;
  height: number;
}

export function computeLayout(
  events: EventMap,
  branches: Record<string, Branch>
): GraphLayout {
  const ordered = sortedEvents(events);
  const orderedBranchIds = branchOrder(events, Object.keys(branches));
  const laneByBranch = new Map<string, number>();
  orderedBranchIds.forEach((id, index) => laneByBranch.set(id, index));

  const laneCount = orderedBranchIds.length;
  const laneWidth = NODE_WIDTH + LANE_GAP;
  const centerX = (laneIndex: number) =>
    PADDING + laneIndex * laneWidth + NODE_WIDTH / 2;
  const centerY = (row: number) =>
    PADDING + row * (NODE_HEIGHT + ROW_GAP) + NODE_HEIGHT / 2;

  const nodes: LaidOutNode[] = ordered.map((event, row) => {
    const laneIndex = laneByBranch.get(event.branchId) ?? 0;
    return {
      id: event.id,
      x: PADDING + laneIndex * laneWidth,
      y: PADDING + row * (NODE_HEIGHT + ROW_GAP),
      row,
      laneIndex
    };
  });
  const nodeById = new Map(nodes.map((node) => [node.id, node]));

  const edges: LaidOutEdge[] = [];
  for (const event of ordered) {
    const child = nodeById.get(event.id);
    if (!child) continue;
    event.parentIds.forEach((parentId, parentIndex) => {
      const parent = nodeById.get(parentId);
      if (!parent) return;
      const x1 = centerX(parent.laneIndex);
      const y1 = centerY(parent.row) + NODE_HEIGHT / 2;
      const x2 = centerX(child.laneIndex);
      const y2 = centerY(child.row) - NODE_HEIGHT / 2;
      const midY = (y1 + y2) / 2;
      const path =
        parent.laneIndex === child.laneIndex
          ? `M ${x1} ${y1} L ${x2} ${y2}`
          : `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;
      edges.push({
        id: `${parentId}->${event.id}#${parentIndex}`,
        fromId: parentId,
        toId: event.id,
        path,
        isMergeParent: event.parentIds.length > 1 && parentIndex === 1
      });
    });
  }

  const width = PADDING * 2 + laneCount * NODE_WIDTH + (laneCount - 1) * LANE_GAP;
  const height = PADDING * 2 + ordered.length * NODE_HEIGHT + (ordered.length - 1) * ROW_GAP;

  return { nodes, nodeById, edges, laneByBranch, width, height };
}
