import { describe, expect, it } from 'vitest';
import { newDoc, oldDoc, sampleAnnotations } from '../data/sampleData';
import { createAnchor, readAnchorText } from './anchor';
import {
  applyMigration,
  assertSingleValidAnchor,
  assignManualAnchor,
  buildMigrationItems,
  markOrphan,
  undoMigration,
} from './migration';
import { suggestMatch } from './matching';
import type { MigrationItem } from './types';

describe('批注迁移台验收测试', () => {
  it('未改动文本给出精确匹配', () => {
    const annotation = sampleAnnotations.find((item) => item.id === 'a2')!;
    const suggestion = suggestMatch(oldDoc, newDoc, annotation);
    expect(suggestion.matchType).toBe('exact');
    expect(suggestion.anchor).not.toBeNull();
    expect(readAnchorText(newDoc, suggestion.anchor!)).toBe(annotation.quote);
  });

  it('段落移动后仍能定位（a2 所在段落从 p3 移到 q5 之前）', () => {
    const annotation = sampleAnnotations.find((item) => item.id === 'a2')!;
    const suggestion = suggestMatch(oldDoc, newDoc, annotation);
    expect(suggestion.paragraphId).toBe('q3');
  });

  it('局部改写通过模糊匹配给出 250ms 位置', () => {
    const annotation = sampleAnnotations.find((item) => item.id === 'a4')!;
    const suggestion = suggestMatch(oldDoc, newDoc, annotation);
    expect(['fuzzy', 'normalized']).toContain(suggestion.matchType);
    expect(suggestion.anchor).not.toBeNull();
    expect(readAnchorText(newDoc, suggestion.anchor!)).toContain('250ms');
  });

  it('重复文本依据上下文消歧，定位到 q6 而非 q7', () => {
    const annotation = sampleAnnotations.find((item) => item.id === 'a5')!;
    const suggestion = suggestMatch(oldDoc, newDoc, annotation);
    expect(suggestion.paragraphId).toBe('q6');
  });

  it('段落删除时保留失效批注，不产生锚点', () => {
    const annotation = sampleAnnotations.find((item) => item.id === 'a7')!;
    const suggestion = suggestMatch(oldDoc, newDoc, annotation);
    expect(suggestion.matchType).toBe('none');
    expect(suggestion.anchor).toBeNull();
  });

  it('迁移后每条批注只绑定一个有效锚点', () => {
    const items = buildMigrationItems(oldDoc, newDoc, sampleAnnotations);
    const { items: migrated } = applyMigration(items, newDoc);
    assertSingleValidAnchor(migrated, newDoc);

    const migratedEntries = migrated.filter(
      (item) => item.status === 'migrated',
    );
    expect(migratedEntries.length).toBeGreaterThan(0);
    for (const item of migratedEntries) {
      expect(item.annotation.anchor).not.toBeNull();
      expect(item.migratedAnchor).not.toBeNull();
      expect(item.annotation.anchor).toEqual(item.migratedAnchor);
    }

    const orphans = migrated.filter((item) => item.status === 'orphan');
    for (const item of orphans) {
      expect(item.annotation.anchor).toBeNull();
    }
  });

  it('撤销迁移恢复原锚点与批注状态', () => {
    const items = buildMigrationItems(oldDoc, newDoc, sampleAnnotations);
    const before = new Map(
      items.map((item) => [
        item.annotation.id,
        {
          anchor: item.annotation.anchor,
          resolved: item.annotation.resolved,
        },
      ]),
    );

    const { items: migrated, snapshot } = applyMigration(items, newDoc);
    const reverted = undoMigration(migrated, snapshot);

    for (const item of reverted) {
      const original = before.get(item.annotation.id)!;
      expect(item.annotation.anchor).toEqual(original.anchor);
      expect(item.annotation.resolved).toBe(original.resolved);
      expect(item.migratedAnchor).toBeNull();
    }
  });

  it('失效批注可显式保留，且不占用锚点', () => {
    const items = buildMigrationItems(oldDoc, newDoc, sampleAnnotations);
    const updated: MigrationItem[] = markOrphan(items, 'a1');
    const entry = updated.find((item) => item.annotation.id === 'a1')!;
    expect(entry.status).toBe('orphan');
    expect(entry.annotation.anchor).toBeNull();
  });

  it('手动指定锚点后迁移绑定该唯一锚点', () => {
    const items = buildMigrationItems(oldDoc, newDoc, sampleAnnotations);
    const targetParagraph = newDoc.paragraphs[0];
    const manual = createAnchor(newDoc, {
      start: 0,
      end: targetParagraph.text.length,
    })!;
    const reassigned = assignManualAnchor(items, newDoc, 'a1', manual);
    const { items: migrated } = applyMigration(reassigned, newDoc, ['a1']);
    const entry = migrated.find((item) => item.annotation.id === 'a1')!;
    expect(entry.status).toBe('migrated');
    expect(entry.annotation.anchor).toEqual(manual);
    expect(entry.migratedAnchor).toEqual(manual);
    assertSingleValidAnchor(migrated, newDoc);
  });

  it('部分迁移不影响其余批注，且可单独撤销', () => {
    const items = buildMigrationItems(oldDoc, newDoc, sampleAnnotations);
    const { items: migrated, snapshot } = applyMigration(items, newDoc, ['a2']);
    const moved = migrated.find((item) => item.annotation.id === 'a2')!;
    const untouched = migrated.find((item) => item.annotation.id === 'a1')!;
    expect(moved.status).toBe('migrated');
    expect(untouched.status).toBe('matched');

    const reverted = undoMigration(migrated, snapshot);
    const restored = reverted.find((item) => item.annotation.id === 'a2')!;
    const original = items.find((item) => item.annotation.id === 'a2')!;
    expect(restored.annotation.anchor).toEqual(original.annotation.anchor);
    expect(restored.annotation.resolved).toBe(original.annotation.resolved);
  });
});
