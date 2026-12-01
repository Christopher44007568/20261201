import {
  addComment,
  createBranch,
  createTimeline,
  editDocument,
  mergeBranches,
  restoreAsNewBranch,
  revertEvent
} from './timeline';
import type { DocTimelineState } from './types';

/**
 * 构造覆盖全部事件类型与跨分支合并的演示数据：
 * main: create → edit → edit →(merge)← feature 分支；含一次回退；
 * 另从旧节点恢复出独立分支，验证祖先关系与不覆盖。
 */
export function buildSeedState(): DocTimelineState {
  let state = createTimeline(
    ['# 产品需求文档', '', '1. 支持多端同步', '2. 支持离线编辑'].join('\n'),
    '产品需求文档'
  );

  state = editDocument(
    state,
    'br_main',
    ['# 产品需求文档', '', '1. 支持多端同步', '2. 支持离线编辑', '3. 支持版本历史'].join('\n'),
    '补充版本历史需求'
  );

  const branched = createBranch(state, 'br_main', 'feature-批注');
  state = branched.state;
  const featureId = branched.branchId;

  state = addComment(state, featureId, '离线编辑需要明确冲突解决策略', '评审：冲突策略待确认');
  state = editDocument(
    state,
    featureId,
    [
      '# 产品需求文档',
      '',
      '1. 支持多端同步',
      '2. 支持离线编辑（自动合并，冲突时人工确认）',
      '3. 支持版本历史'
    ].join('\n'),
    '细化离线编辑说明'
  );

  state = editDocument(
    state,
    'br_main',
    [
      '# 产品需求文档',
      '',
      '1. 支持多端同步',
      '2. 支持离线编辑',
      '3. 支持版本历史',
      '4. 支持分支时间线'
    ].join('\n'),
    '新增分支时间线需求'
  );

  state = mergeBranches(state, 'br_main', featureId);

  const oldEditId = Object.values(state.events).find((event) => event.title === '补充版本历史需求')!.id;
  state = revertEvent(state, 'br_main', oldEditId, '回退「补充版本历史需求」');

  const restoreSource = Object.values(state.events).find(
    (event) => event.title === '新增分支时间线需求'
  )!;
  const restored = restoreAsNewBranch(state, restoreSource.id, 'release-1.0');
  state = restored.state;
  state = editDocument(
    state,
    restored.branchId,
    [
      '# 产品需求文档（1.0 发布版）',
      '',
      '1. 支持多端同步',
      '2. 支持离线编辑',
      '3. 支持版本历史',
      '4. 支持分支时间线'
    ].join('\n'),
    '发布 1.0 文档定稿'
  );

  return state;
}
