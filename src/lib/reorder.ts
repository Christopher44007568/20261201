import { createDocumentIndex } from './indexer';
import type {
  AccessibilityChange,
  DocumentIndex,
  ReferenceChange,
  ReferenceRecord,
  ReorderPreview,
  TocChange
} from './types';

function reorderText(index: DocumentIndex, orderedChapterIds: string[]): string {
  if (index.chapters.length === 0) {
    return index.text;
  }

  const expected = new Set(index.chapterIds);
  if (
    orderedChapterIds.length !== index.chapterIds.length ||
    orderedChapterIds.some((id) => !expected.has(id)) ||
    new Set(orderedChapterIds).size !== index.chapterIds.length
  ) {
    throw new Error('章节顺序必须完整且不能重复');
  }

  const chapterById = new Map(index.chapters.map((chapter) => [chapter.id, chapter]));
  const firstChapterBlock = index.chapters[0].blockStart;
  const prefix = index.blocks
    .slice(0, firstChapterBlock)
    .map((block) => block.raw);
  const ordered = orderedChapterIds.map((id) => {
    const chapter = chapterById.get(id);
    if (!chapter) {
      throw new Error(`未知章节：${id}`);
    }
    return chapter.raw;
  });

  return [...prefix, ...ordered].join('\n');
}

function occurrenceKeys(references: ReferenceRecord[]): Map<string, string> {
  const counts = new Map<string, number>();
  const keys = new Map<string, string>();

  for (const reference of references) {
    const base = [
      reference.sourceHeadingId ?? 'preamble',
      reference.kind,
      reference.raw,
      reference.target
    ].join('|');
    const occurrence = (counts.get(base) ?? 0) + 1;
    counts.set(base, occurrence);
    keys.set(reference.id, `${base}|${occurrence}`);
  }

  return keys;
}

function sourceLabel(index: DocumentIndex, id?: string): string {
  if (!id) {
    return '文首';
  }
  const heading = index.byId[id];
  return heading ? `${heading.number} ${heading.title}` : '未知章节';
}

function buildTocChanges(
  before: DocumentIndex,
  after: DocumentIndex
): TocChange[] {
  const beforeMap = new Map(before.toc.map((item, index) => [item.id, { item, index }]));
  const afterMap = new Map(after.toc.map((item, index) => [item.id, { item, index }]));
  const ids = [
    ...after.toc.map((item) => item.id),
    ...before.toc.map((item) => item.id).filter((id) => !afterMap.has(id))
  ];

  return ids.map((id) => {
    const beforeEntry = beforeMap.get(id);
    const afterEntry = afterMap.get(id);
    const beforeItem = beforeEntry?.item;
    const afterItem = afterEntry?.item;
    const beforePosition = beforeEntry ? beforeEntry.index + 1 : undefined;
    const afterPosition = afterEntry ? afterEntry.index + 1 : undefined;

    return {
      id,
      title: afterItem?.title ?? beforeItem?.title ?? id,
      beforePosition,
      afterPosition,
      beforeNumber: beforeItem?.number ?? '—',
      afterNumber: afterItem?.number ?? '—',
      beforeAccessibleName: beforeItem?.accessibleName ?? '（已移除）',
      afterAccessibleName: afterItem?.accessibleName ?? '（已移除）',
      changed:
        beforePosition !== afterPosition ||
        beforeItem?.number !== afterItem?.number ||
        beforeItem?.accessibleName !== afterItem?.accessibleName
    };
  });
}

function buildReferenceChanges(
  before: DocumentIndex,
  after: DocumentIndex
): ReferenceChange[] {
  const beforeKeys = occurrenceKeys(before.references);
  const afterKeys = occurrenceKeys(after.references);
  const beforeMap = new Map<string, ReferenceRecord>();
  const afterMap = new Map<string, ReferenceRecord>();

  for (const reference of before.references) {
    beforeMap.set(beforeKeys.get(reference.id) ?? reference.id, reference);
  }
  for (const reference of after.references) {
    afterMap.set(afterKeys.get(reference.id) ?? reference.id, reference);
  }

  const keys = [
    ...beforeMap.keys(),
    ...[...afterMap.keys()].filter((key) => !beforeMap.has(key))
  ];

  return keys.map((key) => {
    const beforeReference = beforeMap.get(key);
    const afterReference = afterMap.get(key);
    const beforeSource = sourceLabel(before, beforeReference?.sourceHeadingId);
    const afterSource = sourceLabel(after, afterReference?.sourceHeadingId);
    const beforeTarget = beforeReference?.accessibleName ?? '（已移除）';
    const afterTarget = afterReference?.accessibleName ?? '（已移除）';

    return {
      id: key,
      raw: afterReference?.raw ?? beforeReference?.raw ?? '',
      beforeSource,
      afterSource,
      beforeTarget,
      afterTarget,
      beforeAccessibleName:
        beforeReference?.accessibleName ?? '（引用已移除）',
      afterAccessibleName: afterReference?.accessibleName ?? '（引用已移除）',
      valid: afterReference?.valid ?? beforeReference?.valid ?? false,
      changed:
        beforeSource !== afterSource ||
        beforeTarget !== afterTarget ||
        beforeReference?.valid !== afterReference?.valid
    };
  });
}

export function createReorderPreview(
  before: DocumentIndex,
  orderedChapterIds: string[]
): ReorderPreview {
  const afterText = reorderText(before, orderedChapterIds);
  const after = createDocumentIndex({ text: afterText, previous: before });
  const tocChanges = buildTocChanges(before, after);
  const referenceChanges = buildReferenceChanges(before, after);
  const accessibilityChanges: AccessibilityChange[] = [];

  for (const change of tocChanges) {
    if (change.beforeAccessibleName !== change.afterAccessibleName) {
      accessibilityChanges.push({
        key: `toc:${change.id}`,
        kind: '目录项',
        before: change.beforeAccessibleName,
        after: change.afterAccessibleName
      });
    }
  }

  for (const change of referenceChanges) {
    if (change.beforeAccessibleName !== change.afterAccessibleName) {
      accessibilityChanges.push({
        key: `ref:${change.id}`,
        kind: '正文引用',
        before: change.beforeAccessibleName,
        after: change.afterAccessibleName
      });
    }
  }

  return {
    before,
    after,
    afterText,
    orderedChapterIds,
    tocChanges,
    referenceChanges,
    accessibilityChanges,
    changedCount:
      tocChanges.filter((change) => change.changed).length +
      referenceChanges.filter((change) => change.changed).length
  };
}
