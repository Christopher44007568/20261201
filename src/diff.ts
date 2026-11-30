import { SopDocument, Step, flattenSteps } from './model';

export type ChangeKind = 'added' | 'removed' | 'moved' | 'modified';

export interface StepChange {
  kind: ChangeKind;
  stepId: string;
  title: string;
  detail: string;
}

export interface DocDiff {
  changes: StepChange[];
  materialChanges: string[];
  titleChanged: boolean;
  isEmpty: boolean;
}

function stepSignature(s: Step): string {
  return JSON.stringify({
    t: s.title,
    d: s.detail,
    c: s.cautions,
    m: s.materialIds,
    cond: s.conditions.map((c) => [c.when, c.targetStepId]),
    children: s.children.map((c) => c.id),
  });
}

/** 比较已发布版本与当前草稿，产出结构化变化列表 */
export function diffDocuments(published: SopDocument, draft: SopDocument): DocDiff {
  const oldFlat = new Map(flattenSteps(published.steps).map((f) => [f.step.id, f]));
  const newFlat = new Map(flattenSteps(draft.steps).map((f) => [f.step.id, f]));
  const oldSteps = new Map(flattenSteps(published.steps).map((f) => [f.step.id, f.step]));
  const changes: StepChange[] = [];

  for (const [id, nf] of newFlat) {
    const of = oldFlat.get(id);
    if (!of) {
      changes.push({
        kind: 'added',
        stepId: id,
        title: nf.step.title,
        detail: `新增于位置 ${nf.ordinal}`,
      });
      continue;
    }
    const moved = of.parentId !== nf.parentId || of.index !== nf.index;
    const modified = stepSignature(of.step) !== stepSignature(nf.step);
    if (moved) {
      changes.push({
        kind: 'moved',
        stepId: id,
        title: nf.step.title,
        detail: `位置 ${of.ordinal} → ${nf.ordinal}`,
      });
    }
    if (modified) {
      changes.push({
        kind: 'modified',
        stepId: id,
        title: nf.step.title,
        detail: describeModification(oldSteps.get(id)!, nf.step),
      });
    }
  }
  for (const [id, of] of oldFlat) {
    if (!newFlat.has(id)) {
      changes.push({
        kind: 'removed',
        stepId: id,
        title: of.step.title,
        detail: `原位置 ${of.ordinal}`,
      });
    }
  }

  const materialChanges: string[] = [];
  const oldMats = new Map(published.materials.map((m) => [m.id, m]));
  const newMats = new Map(draft.materials.map((m) => [m.id, m]));
  for (const [id, m] of newMats) {
    const old = oldMats.get(id);
    if (!old) materialChanges.push(`新增材料：${m.name}`);
    else if (JSON.stringify(old) !== JSON.stringify(m))
      materialChanges.push(`修改材料：${old.name} → ${m.name}`);
  }
  for (const [id, m] of oldMats) {
    if (!newMats.has(id)) materialChanges.push(`删除材料：${m.name}`);
  }

  const titleChanged = published.title !== draft.title;
  const isEmpty =
    changes.length === 0 && materialChanges.length === 0 && !titleChanged;
  return { changes, materialChanges, titleChanged, isEmpty };
}

function describeModification(oldS: Step, newS: Step): string {
  const parts: string[] = [];
  if (oldS.title !== newS.title) parts.push(`标题「${oldS.title}」→「${newS.title}」`);
  if (oldS.detail !== newS.detail) parts.push('描述已修改');
  if (JSON.stringify(oldS.cautions) !== JSON.stringify(newS.cautions))
    parts.push('注意事项已修改');
  if (JSON.stringify(oldS.materialIds) !== JSON.stringify(newS.materialIds))
    parts.push('关联材料已修改');
  const oc = JSON.stringify(oldS.conditions.map((c) => [c.when, c.targetStepId]));
  const nc = JSON.stringify(newS.conditions.map((c) => [c.when, c.targetStepId]));
  if (oc !== nc) parts.push('跳转条件已修改');
  return parts.join('；') || '内容已修改';
}
