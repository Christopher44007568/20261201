import type { Segment, SideContent, SideId, ThreeWayModel } from './threeway';

export type Choice = 'base' | 'A' | 'B' | 'manual';

export interface Decision {
  choice: Choice;
  /** choice 为 manual 时的合并文本 */
  manualText: string;
  /** 每次决定的依据（用户填写） */
  rationale: string;
  updatedAt: string;
}

export type DecisionMap = Record<string, Decision>;

export function segmentChanged(seg: Segment): boolean {
  return seg.a.status !== 'same' || seg.b.status !== 'same';
}

export function isConflict(seg: Segment): boolean {
  if (seg.a.status === 'same' || seg.b.status === 'same') return false;
  return seg.a.text !== seg.b.text;
}

/** 默认决定：仅一方修改则采纳该方；双方一致修改则采纳；冲突回退基线并标记待处理 */
export function defaultDecision(seg: Segment): Decision {
  const now = new Date().toISOString();
  const base: Decision = { choice: 'base', manualText: '', rationale: '', updatedAt: now };
  const aCh = seg.a.status !== 'same';
  const bCh = seg.b.status !== 'same';
  if (aCh && !bCh) return { ...base, choice: 'A', rationale: '自动：仅修改稿A变更' };
  if (bCh && !aCh) return { ...base, choice: 'B', rationale: '自动：仅修改稿B变更' };
  if (aCh && bCh && seg.a.text === seg.b.text)
    return { ...base, choice: 'A', rationale: '自动：两稿变更一致' };
  if (aCh && bCh) return { ...base, rationale: '' }; // 冲突，待人工
  return { ...base, rationale: '自动：无变更' };
}

export function initDecisions(model: ThreeWayModel): DecisionMap {
  const map: DecisionMap = {};
  for (const seg of model.segments) {
    if (segmentChanged(seg)) map[seg.id] = defaultDecision(seg);
  }
  return map;
}

function sideText(side: SideContent, base: string | null): string {
  if (side.status === 'same') return base ?? '';
  if (side.status === 'deleted') return '';
  return side.text;
}

/** 段落的最终采用文本 */
export function resolveSegment(seg: Segment, decision: Decision | undefined): string {
  const d = decision ?? defaultDecision(seg);
  switch (d.choice) {
    case 'A':
      return sideText(seg.a, seg.base);
    case 'B':
      return sideText(seg.b, seg.base);
    case 'manual':
      return d.manualText;
    default:
      return seg.base ?? '';
  }
}

/** 导出合并稿全文 */
export function buildMergedText(model: ThreeWayModel, decisions: DecisionMap): string {
  const parts: string[] = [];
  for (const row of model.rows) {
    const texts = row.segments
      .map((seg) => resolveSegment(seg, decisions[seg.id]))
      .filter((t) => t.trim().length > 0);
    if (texts.length > 0) parts.push(texts.join('\n'));
  }
  return parts.join('\n\n') + '\n';
}

export interface UnselectedChange {
  segmentId: string;
  clauseLabel: string;
  side: SideId;
  status: SideContent['status'];
  /** 未被采纳的修改内容 */
  text: string;
  /** 实际采用的选择及依据 */
  adoptedChoice: Choice;
  rationale: string;
}

/**
 * 未选修改清单：与导出稿由同一份 (model, decisions) 推导，保证完全对应。
 * 某侧变更的最终文本不等于该侧文本时，即视为未选。
 */
export function buildUnselectedList(
  model: ThreeWayModel,
  decisions: DecisionMap,
): UnselectedChange[] {
  const list: UnselectedChange[] = [];
  for (const row of model.rows) {
    for (const seg of row.segments) {
      const decision = decisions[seg.id] ?? defaultDecision(seg);
      const resolved = resolveSegment(seg, decision);
      for (const side of ['A', 'B'] as SideId[]) {
        const content = side === 'A' ? seg.a : seg.b;
        if (content.status === 'same') continue;
        const wanted = sideText(content, seg.base);
        if (resolved !== wanted) {
          list.push({
            segmentId: seg.id,
            clauseLabel: row.label,
            side,
            status: content.status,
            text: content.text,
            adoptedChoice: decision.choice,
            rationale: decision.rationale,
          });
        }
      }
    }
  }
  return list;
}

export function unselectedToMarkdown(list: UnselectedChange[]): string {
  if (list.length === 0) return '# 未选修改清单\n\n（无：所有修改均已采纳）\n';
  const lines = ['# 未选修改清单', ''];
  for (const item of list) {
    const statusLabel =
      item.status === 'deleted' ? '删除' : item.status === 'added' ? '新增' : '修改';
    lines.push(`## ${item.clauseLabel} — 修改稿${item.side}（${statusLabel}）`);
    lines.push('');
    lines.push(`- 未采纳内容：${item.text || '（删除该段）'}`);
    lines.push(`- 实际采用：${choiceLabel(item.adoptedChoice)}`);
    lines.push(`- 决定依据：${item.rationale || '（未填写）'}`);
    lines.push('');
  }
  return lines.join('\n');
}

export function choiceLabel(choice: Choice): string {
  switch (choice) {
    case 'A':
      return '修改稿A';
    case 'B':
      return '修改稿B';
    case 'manual':
      return '手动合并';
    default:
      return '基线原文';
  }
}
