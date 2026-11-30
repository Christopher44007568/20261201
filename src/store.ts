import {
  SopDocument,
  PublishedSnapshot,
  Step,
  createStep,
  createMaterial,
  findStep,
  isWithinSubtree,
  collectSubtreeIds,
  allConditions,
  deepClone,
} from './model';

const DRAFT_KEY = 'sop-editor:draft';
const PUBLISHED_KEY = 'sop-editor:published';

export type DropPosition = 'before' | 'after' | 'into';

/** 当前正在拖拽的步骤 id（HTML5 DnD 的 dragover 中无法读取 dataTransfer 数据） */
export const dragState: { stepId: string | null } = { stepId: null };

export interface DeleteBlockReason {
  ownerStepTitle: string;
  conditionWhen: string;
  targetStepTitle: string;
}

export interface MoveCheck {
  ok: boolean;
  reason?: string;
}

function seedDocument(): SopDocument {
  const s1 = createStep('样品准备');
  s1.detail = '称量并记录样品质量，确认样品编号。';
  s1.cautions = ['佩戴手套与护目镜'];
  const s11 = createStep('称量样品');
  s11.detail = '使用分析天平称取 5.00g 样品。';
  const s12 = createStep('记录编号');
  s1.children = [s11, s12];
  const s2 = createStep('加热反应');
  s2.detail = '80℃ 水浴加热 30 分钟。';
  s2.cautions = ['温度不得超过 85℃'];
  s2.conditions = [
    { id: 'cond-seed-1', when: '溶液变浑浊', targetStepId: s1.id },
  ];
  const s3 = createStep('结果判定');
  s3.detail = '观察颜色并记录结果。';
  const doc: SopDocument = {
    title: '示例实验 SOP',
    version: 0,
    materials: [
      { id: 'mat-seed-1', name: '分析天平', spec: '0.1mg 精度', amount: '1 台' },
      { id: 'mat-seed-2', name: '水浴锅', spec: '室温~100℃', amount: '1 台' },
    ],
    steps: [s1, s2, s3],
  };
  s1.materialIds = ['mat-seed-1'];
  s2.materialIds = ['mat-seed-2'];
  return doc;
}

function loadDraft(): SopDocument {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (raw) return JSON.parse(raw) as SopDocument;
  } catch {
    /* 忽略损坏数据，回退到示例 */
  }
  return seedDocument();
}

export class SopStore extends EventTarget {
  draft: SopDocument = loadDraft();
  published: PublishedSnapshot | null = (() => {
    try {
      const raw = localStorage.getItem(PUBLISHED_KEY);
      return raw ? (JSON.parse(raw) as PublishedSnapshot) : null;
    } catch {
      return null;
    }
  })();

  private commit() {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(this.draft));
    this.dispatchEvent(new CustomEvent('change'));
  }

  /** 直接修改 draft 后调用，持久化并通知视图 */
  update(mutate: (doc: SopDocument) => void) {
    mutate(this.draft);
    this.commit();
  }

  addStep(parentId: string | null): Step {
    const step = createStep();
    this.update((doc) => {
      if (!parentId) {
        doc.steps.push(step);
      } else {
        const loc = findStep(doc.steps, parentId);
        loc?.step.children.push(step);
      }
    });
    return step;
  }

  addMaterial() {
    this.update((doc) => doc.materials.push(createMaterial()));
  }

  removeMaterial(id: string) {
    this.update((doc) => {
      doc.materials = doc.materials.filter((m) => m.id !== id);
      const strip = (list: Step[]) => {
        for (const s of list) {
          s.materialIds = s.materialIds.filter((mid) => mid !== id);
          strip(s.children);
        }
      };
      strip(doc.steps);
    });
  }

  /** 校验拖拽移动是否合法：目标位置不能落在被移动子树内部 */
  canMove(stepId: string, targetId: string, _pos: DropPosition): MoveCheck {
    const doc = this.draft;
    const moving = findStep(doc.steps, stepId);
    const target = findStep(doc.steps, targetId);
    if (!moving || !target) return { ok: false, reason: '步骤不存在' };
    if (isWithinSubtree(moving.step, target.step.id)) {
      return { ok: false, reason: '不能将步骤移动到其自身或子步骤内' };
    }
    return { ok: true };
  }

  /**
   * 移动步骤（连同其子步骤整体移动）。
   * 条件引用使用稳定 id，移动后引用自动保持有效；
   * 移动后做完整性检查，若发现悬空引用则回滚。
   */
  moveStep(stepId: string, targetId: string, pos: DropPosition): MoveCheck {
    const check = this.canMove(stepId, targetId, pos);
    if (!check.ok) return check;
    const backup = deepClone(this.draft);
    const doc = this.draft;
    const movingLoc = findStep(doc.steps, stepId)!;
    const moving = movingLoc.step;

    const siblingsOf = (loc: typeof movingLoc) =>
      loc.parent ? loc.parent.children : doc.steps;

    siblingsOf(movingLoc).splice(movingLoc.index, 1);
    // 重新定位目标（同一数组删除后下标可能变化）
    const freshTarget = findStep(doc.steps, targetId)!;
    if (pos === 'into') {
      freshTarget.step.children.push(moving);
    } else {
      const list = siblingsOf(freshTarget);
      const at = pos === 'before' ? freshTarget.index : freshTarget.index + 1;
      list.splice(at, 0, moving);
    }

    const dangling = allConditions(doc.steps).filter(
      (r) => r.condition.targetStepId && !findStep(doc.steps, r.condition.targetStepId),
    );
    if (dangling.length > 0) {
      this.draft = backup;
      return { ok: false, reason: '移动会产生悬空引用，已取消' };
    }
    this.commit();
    return { ok: true };
  }

  /**
   * 删除步骤。若删除后仍存活的条件引用了被删子树中的步骤，
   * 则阻止删除并返回原因列表。
   */
  deleteStep(stepId: string): { ok: boolean; reasons: DeleteBlockReason[] } {
    const doc = this.draft;
    const loc = findStep(doc.steps, stepId);
    if (!loc) return { ok: false, reasons: [] };
    const removedIds = collectSubtreeIds(loc.step);
    const reasons: DeleteBlockReason[] = [];
    for (const ref of allConditions(doc.steps)) {
      const target = ref.condition.targetStepId;
      if (!target || !removedIds.has(target)) continue;
      if (removedIds.has(ref.ownerStep.id)) continue; // 引用随子树一起删除，不阻止
      const targetLoc = findStep(doc.steps, target);
      reasons.push({
        ownerStepTitle: ref.ownerStep.title || '(未命名步骤)',
        conditionWhen: ref.condition.when || '(未填写判定条件)',
        targetStepTitle: targetLoc?.step.title || target,
      });
    }
    if (reasons.length > 0) return { ok: false, reasons };
    this.update((d) => {
      const l = findStep(d.steps, stepId)!;
      const list = l.parent ? l.parent.children : d.steps;
      list.splice(l.index, 1);
    });
    return { ok: true, reasons: [] };
  }

  /** 发布：把当前草稿固化为新版本快照 */
  publish(): PublishedSnapshot {
    const version = (this.published?.version ?? 0) + 1;
    const snapshot: PublishedSnapshot = {
      version,
      publishedAt: new Date().toISOString(),
      doc: deepClone({ ...this.draft, version }),
    };
    this.published = snapshot;
    this.draft.version = version;
    localStorage.setItem(PUBLISHED_KEY, JSON.stringify(snapshot));
    this.commit();
    return snapshot;
  }
}

export const store = new SopStore();
