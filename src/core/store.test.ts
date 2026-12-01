import { beforeEach, describe, expect, it } from 'vitest';
import { createAnchor } from './anchor';
import {
  addComment,
  appendVersionIfChanged,
  buildQueue,
  createVersion,
  filterComments,
  loadState,
  reanchorComment,
  recordResolutionEvent,
  resolveAll,
  restoreVersion,
  saveState,
} from './store';
import type { PersistedState } from './types';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  clear() {
    this.map.clear();
  }
}

Object.assign(globalThis, { localStorage: new MemoryStorage() });

const DOC = [
  '第一段落：审稿系统需要稳定的锚点定位能力。',
  '第二段落：编辑文档不应该让批注无声漂移。',
  '第三段落：失效批注必须显式提示并支持重新定位。',
].join('\n');

function seedState(): PersistedState {
  const version = createVersion(DOC, '初始版本', 'seed');
  return {
    schemaVersion: 1,
    versions: [version],
    comments: [],
    currentReviewer: '甲',
  };
}

beforeEach(() => {
  localStorage.clear();
});

describe('持久化', () => {
  it('状态可保存并原样读回', () => {
    const state = seedState();
    saveState(state);
    const loaded = loadState();
    expect(loaded?.versions[0]?.contentHash).toBe(
      state.versions[0]?.contentHash,
    );
    expect(loaded?.comments).toEqual([]);
  });
});

describe('版本管理', () => {
  it('文本无变化时不产生重复快照', () => {
    const state = seedState();
    expect(appendVersionIfChanged(state, DOC, '再次保存')).toBeNull();
  });

  it('文本变化后产生快照；恢复旧版本生成 restore 快照且文本一致', () => {
    const state = seedState();
    const edited = DOC.replace('无声漂移', '悄悄漂移');
    const snap = appendVersionIfChanged(state, edited, '编辑后快照');
    expect(snap).not.toBeNull();
    const next = snap!.state;

    const oldVersion = next.versions[0]!;
    const restored = restoreVersion(next, oldVersion);
    expect(restored.version.reason).toBe('restore');
    expect(restored.version.text).toBe(DOC);
    expect(restored.version.restoredFromId).toBe(oldVersion.id);
    expect(restored.state.versions.length).toBe(3);
  });
});

describe('批注队列与筛选', () => {
  it('按审阅人筛选，失效批注在队列中置顶', () => {
    let state = seedState();
    const v1 = state.versions[0]!;

    const make = (quote: string, author: string) => {
      const start = DOC.indexOf(quote);
      const anchor = createAnchor({ text: DOC, start, end: start + quote.length });
      const result = addComment(state, anchor, author, `批注 ${quote}`, v1.id);
      state = result.state;
      return result.comment;
    };

    const c1 = make('稳定的锚点定位能力', '甲');
    make('无声漂移', '乙');
    make('显式提示', '甲');

    const filtered = filterComments(state.comments, {
      authors: ['甲'],
      statuses: [],
    });
    expect(filtered.map((c) => c.author)).toEqual(['甲', '甲']);

    const edited = DOC.replace('稳定的锚点定位能力', '可靠的引用机制');
    const resolutions = resolveAll(state.comments, edited);
    expect(resolutions.get(c1.id)?.state).toBe('orphan');

    const queue = buildQueue(filtered, resolutions);
    expect(queue[0]?.id).toBe(c1.id);

    const withEvents = recordResolutionEvent(
      state,
      c1.id,
      resolutions.get(c1.id)!,
      'ver_edited',
    );
    const comment = withEvents.comments.find((c) => c.id === c1.id)!;
    expect(comment.events.at(-1)?.state).toBe('orphan');

    const again = recordResolutionEvent(
      withEvents,
      c1.id,
      resolutions.get(c1.id)!,
      'ver_edited',
    );
    expect(
      again.comments.find((c) => c.id === c1.id)?.events.length,
    ).toBe(comment.events.length);
  });

  it('人工重定位写入审计事件并恢复 exact', () => {
    let state = seedState();
    const v1 = state.versions[0]!;
    const start = DOC.indexOf('无声漂移');
    const anchor = createAnchor({
      text: DOC,
      start,
      end: start + '无声漂移'.length,
    });
    const added = addComment(state, anchor, '甲', '措辞建议', v1.id);
    state = added.state;

    const edited = DOC.replace('无声漂移', '悄悄漂移');
    const editedVersion = appendVersionIfChanged(state, edited, '编辑后快照')!;
    state = editedVersion.state;

    const newStart = edited.indexOf('悄悄漂移');
    const nextAnchor = createAnchor({
      text: edited,
      start: newStart,
      end: newStart + '悄悄漂移'.length,
    });
    state = reanchorComment(
      state,
      added.comment.id,
      nextAnchor,
      {
        start: newStart,
        end: newStart + '悄悄漂移'.length,
        paragraphIndex: nextAnchor.paragraphIndex,
      },
      editedVersion.version.id,
      '用户手动重新定位到新措辞',
    );

    const resolutions = resolveAll(state.comments, edited);
    expect(resolutions.get(added.comment.id)?.state).toBe('exact');
    const comment = state.comments[0]!;
    expect(comment.events.at(-1)?.detail).toContain('手动重新定位');
    // 重新恢复旧版本：旧锚点信息被替换，行为仍确定可重复
    const restored = restoreVersion(state, state.versions[0]!);
    const restoredResolution = resolveAll(
      restored.state.comments,
      restored.version.text,
    );
    const twice = resolveAll(restored.state.comments, restored.version.text);
    expect(JSON.stringify([...restoredResolution])).toBe(
      JSON.stringify([...twice]),
    );
    expect(comment.id).toBe(added.comment.id);
  });
});
