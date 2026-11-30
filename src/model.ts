/** 数据模型与树操作工具。所有数据仅存于浏览器本地。 */
export interface Material {
  id: string;
  name: string;
  spec: string;
  amount: string;
}

/** 判定/跳转条件：满足 when 时跳转到 targetStepId 指向的步骤 */
export interface Condition {
  id: string;
  when: string;
  targetStepId: string | null;
}

export interface Step {
  id: string;
  title: string;
  detail: string;
  /** 注意事项 */
  cautions: string[];
  /** 关联材料 id 列表 */
  materialIds: string[];
  conditions: Condition[];
  children: Step[];
}

export interface SopDocument {
  title: string;
  version: number;
  materials: Material[];
  steps: Step[];
}

export interface PublishedSnapshot {
  version: number;
  publishedAt: string;
  doc: SopDocument;
}

let counter = 0;
export function genId(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}`;
}

export function createStep(title = '新步骤'): Step {
  return {
    id: genId('step'),
    title,
    detail: '',
    cautions: [],
    materialIds: [],
    conditions: [],
    children: [],
  };
}

export function createMaterial(name = '新材料'): Material {
  return { id: genId('mat'), name, spec: '', amount: '' };
}

export function createCondition(): Condition {
  return { id: genId('cond'), when: '', targetStepId: null };
}

export interface StepLocation {
  step: Step;
  parent: Step | null;
  /** 在兄弟节点中的下标 */
  index: number;
  /** 从根开始的深度，根步骤为 0 */
  depth: number;
}

export function findStep(steps: Step[], id: string): StepLocation | null {
  const walk = (list: Step[], parent: Step | null, depth: number): StepLocation | null => {
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (s.id === id) return { step: s, parent, index: i, depth };
      const found = walk(s.children, s, depth + 1);
      if (found) return found;
    }
    return null;
  };
  return walk(steps, null, 0);
}

/** id 是否为 root 子树内的步骤（含 root 自身） */
export function isWithinSubtree(root: Step, id: string): boolean {
  if (root.id === id) return true;
  return root.children.some((c) => isWithinSubtree(c, id));
}

/** 收集某步骤子树的全部步骤 id */
export function collectSubtreeIds(step: Step, out: Set<string> = new Set()): Set<string> {
  out.add(step.id);
  step.children.forEach((c) => collectSubtreeIds(c, out));
  return out;
}

export interface FlatStep {
  step: Step;
  depth: number;
  parentId: string | null;
  index: number;
  /** 形如 1.2.3 的序号 */
  ordinal: string;
}

export function flattenSteps(steps: Step[]): FlatStep[] {
  const out: FlatStep[] = [];
  const walk = (list: Step[], depth: number, parentId: string | null, prefix: string) => {
    list.forEach((s, i) => {
      const ordinal = prefix ? `${prefix}.${i + 1}` : `${i + 1}`;
      out.push({ step: s, depth, parentId, index: i, ordinal });
      walk(s.children, depth + 1, s.id, ordinal);
    });
  };
  walk(steps, 0, null, '');
  return out;
}

export interface ConditionRef {
  ownerStep: Step;
  condition: Condition;
}

/** 遍历文档中全部条件及其所属步骤 */
export function allConditions(steps: Step[]): ConditionRef[] {
  const out: ConditionRef[] = [];
  const walk = (list: Step[]) => {
    for (const s of list) {
      s.conditions.forEach((c) => out.push({ ownerStep: s, condition: c }));
      walk(s.children);
    }
  };
  walk(steps);
  return out;
}

export function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
