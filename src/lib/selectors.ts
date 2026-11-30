import type { Alignment, CheckResult, ReviewState, Side } from '../types';
import { runChecks } from './check';

export interface AlignmentView {
  alignment: Alignment;
  zhId: string;
  enId: string;
  checks: CheckResult[];
  /** Check types with mismatch/missing that are not marked reviewed. */
  openIssues: CheckResult[];
}

export function buildAlignmentViews(state: ReviewState): AlignmentView[] {
  return state.alignments
    .map((alignment) => {
      const zh = state.zh.paragraphs.find((p) => p.id === alignment.zhId);
      const en = state.en.paragraphs.find((p) => p.id === alignment.enId);
      if (!zh || !en) return null;
      const checks = runChecks(zh.text, en.text);
      const openIssues = checks.filter((result) => {
        if (result.verdict !== 'mismatch') return false;
        const resolution = alignment.resolutions[result.type];
        return resolution !== 'reviewed' && resolution !== 'ignored';
      });
      return { alignment, zhId: zh.id, enId: en.id, checks, openIssues };
    })
    .filter((v): v is AlignmentView => v !== null);
}

export function unalignedParagraphs(state: ReviewState, side: Side) {
  const linked = new Set(
    state.alignments.map((a) => (side === 'zh' ? a.zhId : a.enId)),
  );
  return state[side].paragraphs.filter((p) => !linked.has(p.id));
}

export function alignmentByParagraph(state: ReviewState): Map<string, Alignment> {
  const map = new Map<string, Alignment>();
  for (const alignment of state.alignments) {
    map.set(alignment.zhId, alignment);
    map.set(alignment.enId, alignment);
  }
  return map;
}

export interface ReviewSummary {
  zhTotal: number;
  enTotal: number;
  aligned: number;
  zhUnaligned: number;
  enUnaligned: number;
  pendingAlignments: number;
  openIssues: number;
}

export function summarize(state: ReviewState): ReviewSummary {
  const views = buildAlignmentViews(state);
  return {
    zhTotal: state.zh.paragraphs.length,
    enTotal: state.en.paragraphs.length,
    aligned: views.length,
    zhUnaligned: unalignedParagraphs(state, 'zh').length,
    enUnaligned: unalignedParagraphs(state, 'en').length,
    pendingAlignments: views.filter((v) => v.alignment.status === 'pending').length,
    openIssues: views.reduce((sum, v) => sum + v.openIssues.length, 0),
  };
}
