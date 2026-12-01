import type {
  Annotation,
  DocDocument,
  MatchSuggestion,
  MigrationItem,
  MigrationSnapshot,
  TextAnchor,
} from './types';
import { isAnchorValid } from './anchor';
import { suggestAll } from './matching';

let snapshotSequence = 0;

/** 依据旧文档批注构建初始工作项，并为每条批注生成目标建议 */
export function buildMigrationItems(
  oldDoc: DocDocument,
  newDoc: DocDocument,
  annotations: Annotation[],
): MigrationItem[] {
  const suggestions = suggestAll(oldDoc, newDoc, annotations);
  const suggestionById = new Map(
    suggestions.map((suggestion) => [suggestion.annotationId, suggestion]),
  );

  return annotations.map((annotation) => {
    const suggestion = suggestionById.get(annotation.id) ?? null;
    return {
      annotation,
      status: suggestion && suggestion.anchor ? 'matched' : 'orphan',
      suggestion,
      migratedAnchor: null,
      originalAnchor: annotation.anchor,
      originalResolved: annotation.resolved,
    };
  });
}

function makeSnapshot(
  items: MigrationItem[],
  annotationIds: string[],
  label: string,
): MigrationSnapshot {
  snapshotSequence += 1;
  const idSet = new Set(annotationIds);
  return {
    id: `snapshot-${Date.now()}-${snapshotSequence}`,
    createdAt: new Date().toISOString(),
    label,
    items: items
      .filter((item) => idSet.has(item.annotation.id))
      .map((item) => ({
        annotationId: item.annotation.id,
        anchor: item.annotation.anchor,
        resolved: item.annotation.resolved,
        status: item.status,
      })),
  };
}

export interface MigrationResult {
  items: MigrationItem[];
  snapshot: MigrationSnapshot;
}

/**
 * 生效迁移：每条批注只会绑定一个有效锚点。
 * 无有效建议的批注保持失效，不写入锚点。
 */
export function applyMigration(
  items: MigrationItem[],
  newDoc: DocDocument,
  annotationIds?: string[],
): MigrationResult {
  const idSet = annotationIds ? new Set(annotationIds) : null;
  const targets = items.filter(
    (item) => !idSet || idSet.has(item.annotation.id),
  );
  const snapshot = makeSnapshot(
    items,
    targets.map((item) => item.annotation.id),
    idSet ? '部分迁移' : '批量迁移',
  );

  const nextItems = items.map((item) => {
    if (idSet && !idSet.has(item.annotation.id)) return item;
    const anchor = item.suggestion?.anchor ?? null;
    if (!anchor || !isAnchorValid(newDoc, anchor)) {
      return {
        ...item,
        status: 'orphan' as const,
        migratedAnchor: null,
        annotation: { ...item.annotation, anchor: null },
      };
    }
    return {
      ...item,
      status: 'migrated' as const,
      migratedAnchor: anchor,
      annotation: { ...item.annotation, anchor },
    };
  });

  return { items: nextItems, snapshot };
}

/** 撤销迁移：按快照恢复每条批注的原锚点与 resolved 状态 */
export function undoMigration(
  items: MigrationItem[],
  snapshot: MigrationSnapshot,
): MigrationItem[] {
  const snapshotById = new Map(
    snapshot.items.map((entry) => [entry.annotationId, entry]),
  );
  return items.map((item) => {
    const entry = snapshotById.get(item.annotation.id);
    if (!entry) return item;
    return {
      ...item,
      status: 'reverted',
      migratedAnchor: null,
      annotation: {
        ...item.annotation,
        anchor: entry.anchor,
        resolved: entry.resolved,
      },
    };
  });
}

/** 手动指定目标锚点（界面选区后调用），同样受单锚点与有效性约束 */
export function assignManualAnchor(
  items: MigrationItem[],
  newDoc: DocDocument,
  annotationId: string,
  anchor: TextAnchor,
): MigrationItem[] {
  if (!isAnchorValid(newDoc, anchor)) {
    throw new Error('手动锚点在新文档中无效');
  }
  return items.map((item) => {
    if (item.annotation.id !== annotationId) return item;
    const suggestion: MatchSuggestion = {
      annotationId,
      matchType: 'fuzzy',
      confidence: 1,
      anchor,
      paragraphId: anchor.paragraphId,
      reasons: ['人工指定的目标位置'],
    };
    return {
      ...item,
      status: 'matched',
      suggestion,
      migratedAnchor:
        item.status === 'migrated' ? anchor : item.migratedAnchor,
      annotation:
        item.status === 'migrated'
          ? { ...item.annotation, anchor }
          : item.annotation,
    };
  });
}

/** 放弃建议，显式保留为失效批注 */
export function markOrphan(
  items: MigrationItem[],
  annotationId: string,
): MigrationItem[] {
  return items.map((item) => {
    if (item.annotation.id !== annotationId) return item;
    return {
      ...item,
      status: 'orphan',
      migratedAnchor:
        item.status === 'migrated' ? item.migratedAnchor : null,
      annotation:
        item.status === 'migrated'
          ? item.annotation
          : { ...item.annotation, anchor: null },
    };
  });
}

/** 不变量检查：每条已迁移批注恰好绑定一个有效锚点 */
export function assertSingleValidAnchor(
  items: MigrationItem[],
  newDoc: DocDocument,
): void {
  for (const item of items) {
    if (item.status !== 'migrated') continue;
    const anchors = [item.annotation.anchor, item.migratedAnchor].filter(
      (anchor): anchor is TextAnchor => anchor !== null,
    );
    if (anchors.length !== 2 || anchors[0] !== anchors[1]) {
      throw new Error(`批注 ${item.annotation.id} 锚点不一致`);
    }
    if (!isAnchorValid(newDoc, anchors[0])) {
      throw new Error(`批注 ${item.annotation.id} 锚点已失效`);
    }
  }
}
