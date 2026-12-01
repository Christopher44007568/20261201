/**
 * 分支感知文档时间线的领域模型。
 * 全部数据只保存在浏览器本地（localStorage），不依赖任何后端。
 */

export type EventType =
  | 'create'
  | 'edit'
  | 'merge'
  | 'comment'
  | 'revert'
  | 'restore';

export interface TimelineEvent {
  /** 全局唯一 ID */
  id: string;
  /** 单调递增序号，决定同屏的垂直排列顺序 */
  seq: number;
  type: EventType;
  /** 事件所属分支 */
  branchId: string;
  /**
   * DAG 父节点：普通事件为 1 个；合并事件为 2 个（双向来源）；
   * 初始创建事件为 0 个。
   */
  parentIds: string[];
  timestamp: number;
  title: string;
  /** 事件产生后的文档全文快照（comment 事件与父节点相同） */
  snapshot: string;
  /** 批注正文（comment 事件）或补充说明 */
  note?: string;
  /** revert 事件：被回退的目标事件 ID */
  revertTargetId?: string;
  /** restore 事件：恢复来源节点 ID */
  restoredFromId?: string;
  /** restore 事件：本次恢复创建的新分支 ID */
  newBranchId?: string;
  /** merge 事件：三方合并的共同祖先（merge base）ID */
  mergeBaseId?: string;
  /** merge 事件：是否存在需要人工处理的冲突 */
  conflict?: boolean;
}

export interface Branch {
  id: string;
  name: string;
  color: string;
  createdAt: number;
  /** 分支起点事件；主分支为 undefined */
  createdFromEventId?: string;
  /** 分支当前末端事件 ID */
  headId: string;
}

export interface DocTimelineState {
  version: 1;
  branches: Record<string, Branch>;
  events: Record<string, TimelineEvent>;
  /** 初始创建事件 ID */
  rootId: string;
  seqCounter: number;
  currentBranchId: string;
  updatedAt: number;
}

export interface EventFilter {
  types: Set<EventType>;
  branchIds: Set<string>;
  text: string;
}

export interface MergeResult {
  text: string;
  conflict: boolean;
}

export const ALL_EVENT_TYPES: EventType[] = [
  'create',
  'edit',
  'merge',
  'comment',
  'revert',
  'restore'
];

export const EVENT_LABELS: Record<EventType, string> = {
  create: '创建',
  edit: '修改',
  merge: '合并',
  comment: '批注',
  revert: '回退',
  restore: '恢复'
};

export const BRANCH_COLORS = [
  '#6366f1',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#ec4899',
  '#14b8a6'
];
