import { describe, expect, it } from 'vitest';
import { HistoryStack } from './history';
import { createDocumentIndex } from './indexer';
import { createReorderPreview } from './reorder';
import type { HistorySnapshot } from './types';

function snapshot(
  text: string,
  scrollTop: number
): HistorySnapshot {
  return {
    text,
    index: createDocumentIndex({ text }),
    scroll: {
      editorTop: scrollTop,
      previewTop: scrollTop * 2,
      tocTop: scrollTop * 3,
      activeAnchorId: 'chapter'
    },
    label: '测试快照'
  };
}

describe('history stack', () => {
  it('restores text, index and scroll snapshots through undo and redo', () => {
    const history = new HistoryStack();
    const first = snapshot('# Chapter\n\nFirst', 30);
    const second = snapshot('# Chapter\n\nSecond', 140);

    history.record(first);
    const restored = history.undo(second);
    expect(restored).toBe(first);
    expect(restored?.index.text).toContain('First');
    expect(restored?.scroll).toEqual({
      editorTop: 30,
      previewTop: 60,
      tocTop: 90,
      activeAnchorId: 'chapter'
    });

    const redone = history.redo(first);
    expect(redone).toBe(second);
    expect(redone?.scroll.previewTop).toBe(280);
  });

  it('clears redo after a new edit and ignores duplicate snapshots', () => {
    const history = new HistoryStack();
    const first = snapshot('# One\n\nA', 10);
    const second = snapshot('# One\n\nB', 20);

    history.record(first);
    history.record(first);
    expect(history.undoCount).toBe(1);
    history.undo(second);
    history.record(snapshot('# One\n\nC', 30));
    expect(history.canRedo).toBe(false);
  });

  it('restores the pre-reorder outline, references and scroll state', () => {
    const history = new HistoryStack();
    const text = `# Alpha

See [[#Beta|Beta]].

# Beta

Beta body.`;
    const before = createDocumentIndex({ text });
    const preview = createReorderPreview(before, [
      before.chapterIds[1],
      before.chapterIds[0]
    ]);
    const beforeSnapshot: HistorySnapshot = {
      text,
      index: before,
      scroll: {
        editorTop: 120,
        previewTop: 430,
        tocTop: 88,
        activeAnchorId: before.chapterIds[0]
      },
      label: '章节重排提交'
    };
    const afterSnapshot: HistorySnapshot = {
      text: preview.afterText,
      index: preview.after,
      scroll: {
        editorTop: 0,
        previewTop: 30,
        tocTop: 0,
        activeAnchorId: preview.after.chapterIds[0]
      },
      label: '当前'
    };

    history.record(beforeSnapshot);
    const restored = history.undo(afterSnapshot);

    expect(restored?.text).toBe(text);
    expect(restored?.index.toc).toEqual(before.toc);
    expect(restored?.index.references).toEqual(before.references);
    expect(restored?.scroll).toEqual(beforeSnapshot.scroll);
  });
});
