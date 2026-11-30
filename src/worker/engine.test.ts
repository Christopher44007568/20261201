import { describe, expect, it } from 'vitest';
import { RepairEngine } from './engine';

describe('RepairEngine transactions', () => {
  it('restores the exact fingerprint and rule counts after batch undo', async () => {
    const engine = new RepairEngine(() => undefined);
    await engine.importSynthetic(0.35);
    const before = engine.currentFingerprint();
    const snapshot = engine.snapshot(0);
    expect(snapshot.summary.recordCount).toBeGreaterThan(1000);
    expect(before.ruleCounts.range).toBeGreaterThan(0);

    engine.applyBulk({
      rule: 'range',
      scope: 'all',
      operation: { rule: 'range', strategy: 'clamp' },
    });
    const after = engine.currentFingerprint();
    expect(after.fingerprint).not.toBe(before.fingerprint);
    expect(after.ruleCounts.range).toBe(0);

    engine.undo();
    const restored = engine.currentFingerprint();
    expect(restored.fingerprint).toBe(before.fingerprint);
    expect(restored.ruleCounts).toEqual(before.ruleCounts);
    expect(restored.readingCount).toBe(before.readingCount);
  });
});
