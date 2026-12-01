import { describe, expect, it } from 'vitest';
import { docV1 } from '../src/data/v1.js';
import { docV2 } from '../src/data/v2.js';
import { diffVersions } from '../src/lib/diff.js';
import { paginate } from '../src/lib/paginate.js';
import { canPublish, highRiskChanges } from '../src/lib/publishGate.js';

const changes = diffVersions(docV1, docV2);
const { pages, pageOfBlock } = paginate(docV2);

describe('diffVersions', () => {
  it('识别新增、修改、删除与高风险项', () => {
    expect(changes.some((c) => c.kind === 'added')).toBe(true);
    expect(changes.some((c) => c.kind === 'modified')).toBe(true);
    expect(changes.some((c) => c.kind === 'removed')).toBe(true);
    expect(highRiskChanges(changes).length).toBeGreaterThan(0);
  });

  it('责任/隐私类条款修改被标记为高风险', () => {
    const privacy = changes.find((c) => c.anchorBlockId === 's4-b2');
    const liability = changes.find((c) => c.anchorBlockId === 's5-b2');
    expect(privacy?.risk).toBe('high');
    expect(liability?.risk).toBe('high');
  });
});

describe('paginate 与变更定位对应', () => {
  it('每个有锚点的变更都能解析到预览页码', () => {
    for (const c of changes) {
      if (!c.anchorBlockId) continue;
      const page = pageOfBlock.get(c.anchorBlockId);
      expect(page, `变更 ${c.id} 应有页码`).toBeTypeOf('number');
      expect(page!).toBeGreaterThanOrEqual(1);
      expect(page!).toBeLessThanOrEqual(pages.length);
    }
  });

  it('锚点块确实位于其页码对应的页上', () => {
    for (const c of changes) {
      if (!c.anchorBlockId) continue;
      const page = pages[pageOfBlock.get(c.anchorBlockId)! - 1];
      expect(page.blocks.some((b) => b.id === c.anchorBlockId)).toBe(true);
    }
  });

  it('页码连续且从 1 开始', () => {
    pages.forEach((p, i) => expect(p.pageNumber).toBe(i + 1));
  });

  it('被引用脚注出现在引用块的同一页', () => {
    for (const page of pages) {
      const refs = page.blocks.flatMap((b) => b.footnoteIds ?? []);
      for (const fid of refs) {
        expect(page.footnotes.some((f) => f.id === fid)).toBe(true);
      }
    }
  });
});

describe('发布门禁', () => {
  const high = highRiskChanges(changes);

  it('未确认任何高风险变更时禁止发布', () => {
    expect(canPublish(changes, new Set())).toBe(false);
  });

  it('仅确认部分高风险变更时禁止发布', () => {
    const partial = new Set(high.slice(1).map((c) => c.id));
    expect(canPublish(changes, partial)).toBe(false);
  });

  it('全部高风险变更确认后允许发布', () => {
    const all = new Set(high.map((c) => c.id));
    expect(canPublish(changes, all)).toBe(true);
  });

  it('取消任一确认后回到禁止发布状态', () => {
    const all = new Set(high.map((c) => c.id));
    for (const c of high) {
      const revoked = new Set(all);
      revoked.delete(c.id);
      expect(canPublish(changes, revoked)).toBe(false);
    }
  });
});
