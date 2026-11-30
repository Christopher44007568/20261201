import { describe, expect, it } from 'vitest';
import { INITIAL_STATE, purgeAlignments, reducer } from './reducer';
import type { Alignment, ReviewState } from '../types';
import { buildAlignmentViews, unalignedParagraphs } from './selectors';
import { buildReport } from './report';

function seededState(): ReviewState {
  let state = reducer(INITIAL_STATE, {
    type: 'loadDocument',
    side: 'zh',
    raw: '第一条 金额为人民币1,200,000元，日期2026年3月1日。\n第二条 无争议条款。',
    fileName: 'zh.txt',
  });
  state = reducer(state, {
    type: 'loadDocument',
    side: 'en',
    raw: 'Article 1 The amount is RMB 1,000,000, dated March 1, 2026.\nArticle 2 Clean clause.',
    fileName: 'en.txt',
  });
  const zh = state.zh.paragraphs[0];
  const en = state.en.paragraphs[0];
  state = reducer(state, { type: 'link', zhId: zh.id, enId: en.id });
  return state;
}

describe('purgeAlignments', () => {
  it('removes alignments pointing at deleted paragraphs', () => {
    const alignment: Alignment = {
      id: 'a1',
      zhId: 'z1',
      enId: 'e1',
      status: 'pending',
      resolutions: {},
      note: '',
      createdAt: 0,
    };
    expect(purgeAlignments([alignment], new Set(['z1']), new Set(['e1']))).toHaveLength(1);
    expect(purgeAlignments([alignment], new Set(['z2']), new Set(['e1']))).toHaveLength(0);
    expect(purgeAlignments([alignment], new Set(['z1']), new Set(['e2']))).toHaveLength(0);
  });
});

describe('delete cascade (acceptance requirement)', () => {
  it('drops the alignment when the zh paragraph is deleted', () => {
    const state = seededState();
    expect(state.alignments).toHaveLength(1);
    const zhId = state.zh.paragraphs[0].id;
    const next = reducer(state, { type: 'deleteParagraph', side: 'zh', paragraphId: zhId });
    expect(next.alignments).toHaveLength(0);
    // The English side remains but is now unaligned.
    expect(next.en.paragraphs).toHaveLength(2);
    expect(unalignedParagraphs(next, 'en').map((p) => p.order)).toContain(0);
  });

  it('drops the alignment when the en paragraph is deleted', () => {
    const state = seededState();
    const enId = state.en.paragraphs[0].id;
    const next = reducer(state, { type: 'deleteParagraph', side: 'en', paragraphId: enId });
    expect(next.alignments).toHaveLength(0);
    expect(unalignedParagraphs(next, 'zh').map((p) => p.order)).toContain(0);
  });

  it('reloading a document purges stale alignments', () => {
    const state = seededState();
    const next = reducer(state, {
      type: 'loadDocument',
      side: 'zh',
      raw: '全新的中文内容。',
      fileName: 'zh2.txt',
    });
    expect(next.alignments).toHaveLength(0);
  });
});

describe('checks and resolutions', () => {
  it('flags amount mismatch and date match', () => {
    const state = seededState();
    const views = buildAlignmentViews(state);
    expect(views).toHaveLength(1);
    const byType = new Map(views[0].checks.map((c) => [c.type, c]));
    expect(byType.get('numbering')?.verdict).toBe('match');
    expect(byType.get('amount')?.verdict).toBe('mismatch');
    expect(byType.get('date')?.verdict).toBe('match');
    expect(views[0].openIssues.some((i) => i.type === 'amount')).toBe(true);
  });

  it('resolution removes the issue from the open list', () => {
    const state = seededState();
    const alignmentId = state.alignments[0].id;
    const next = reducer(state, {
      type: 'setResolution',
      alignmentId,
      checkType: 'amount',
      status: 'reviewed',
    });
    const views = buildAlignmentViews(next);
    expect(views[0].openIssues.some((i) => i.type === 'amount')).toBe(false);
  });

  it('does not count mutual absence as an open issue', () => {
    let state = reducer(INITIAL_STATE, {
      type: 'loadDocument',
      side: 'zh',
      raw: '第六条 双方应友好协商解决争议。',
      fileName: 'zh.txt',
    });
    state = reducer(state, {
      type: 'loadDocument',
      side: 'en',
      raw: 'Article 6 The parties shall settle disputes amicably.',
      fileName: 'en.txt',
    });
    state = reducer(state, {
      type: 'link',
      zhId: state.zh.paragraphs[0].id,
      enId: state.en.paragraphs[0].id,
    });
    const views = buildAlignmentViews(state);
    expect(views[0].openIssues).toHaveLength(0);
  });
});

describe('report', () => {
  it('includes unaligned paragraphs and unresolved differences', () => {
    const state = seededState();
    const report = buildReport(state);
    expect(report).toContain('未对齐段落');
    expect(report).toContain('未解决差异');
    expect(report).toContain('Clean clause');
    expect(report).toContain('金额');
  });

  it('reports no open issues after everything is resolved', () => {
    let state = seededState();
    const alignmentId = state.alignments[0].id;
    for (const check of buildAlignmentViews(state)[0].openIssues) {
      state = reducer(state, {
        type: 'setResolution',
        alignmentId,
        checkType: check.type,
        status: 'reviewed',
      });
    }
    expect(buildReport(state)).toContain('无未解决差异。');
  });
});
