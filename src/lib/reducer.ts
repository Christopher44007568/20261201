import type {
  Alignment,
  CheckType,
  DocState,
  Paragraph,
  ReviewState,
  ReviewStatus,
  Side,
} from '../types';
import { buildParagraphs, makeId } from './parse';

export type Action =
  | { type: 'loadDocument'; side: Side; raw: string; fileName: string | null }
  | { type: 'deleteParagraph'; side: Side; paragraphId: string }
  | { type: 'addParagraph'; side: Side; text: string }
  | { type: 'editParagraph'; side: Side; paragraphId: string; text: string }
  | { type: 'link'; zhId: string; enId: string }
  | { type: 'unlink'; alignmentId: string }
  | { type: 'setAlignmentStatus'; alignmentId: string; status: ReviewStatus }
  | { type: 'setResolution'; alignmentId: string; checkType: CheckType; status: ReviewStatus }
  | { type: 'setNote'; alignmentId: string; note: string }
  | { type: 'replaceState'; state: ReviewState }
  | { type: 'resetAll' };

export const EMPTY_DOC: DocState = { paragraphs: [], loadedAt: null, fileName: null };

export const INITIAL_STATE: ReviewState = {
  zh: { ...EMPTY_DOC },
  en: { ...EMPTY_DOC },
  alignments: [],
};

function docFromRaw(side: Side, raw: string, fileName: string | null): DocState {
  return {
    paragraphs: buildParagraphs(raw, side),
    loadedAt: Date.now(),
    fileName,
  };
}

function removeParagraph(doc: DocState, paragraphId: string): DocState {
  const paragraphs = doc.paragraphs
    .filter((p) => p.id !== paragraphId)
    .map((p, index) => ({ ...p, order: index }));
  return { ...doc, paragraphs };
}

function addParagraph(doc: DocState, side: Side, text: string): DocState {
  const paragraph: Paragraph = {
    id: makeId(side),
    side,
    order: doc.paragraphs.length,
    text: text.trim(),
  };
  return { ...doc, paragraphs: [...doc.paragraphs, paragraph] };
}

function editParagraph(doc: DocState, paragraphId: string, text: string): DocState {
  return {
    ...doc,
    paragraphs: doc.paragraphs.map((p) =>
      p.id === paragraphId ? { ...p, text } : p,
    ),
  };
}

/**
 * Cascade rule (acceptance requirement): when a paragraph on either side is
 * deleted, every alignment referencing it must be removed so the surviving
 * side can never point at a dangling block.
 */
export function purgeAlignments(
  alignments: Alignment[],
  zhIds: Set<string>,
  enIds: Set<string>,
): Alignment[] {
  return alignments.filter((a) => zhIds.has(a.zhId) && enIds.has(a.enId));
}

export function reducer(state: ReviewState, action: Action): ReviewState {
  switch (action.type) {
    case 'loadDocument': {
      const doc = docFromRaw(action.side, action.raw, action.fileName);
      const next: ReviewState =
        action.side === 'zh'
          ? { ...state, zh: doc }
          : { ...state, en: doc };
      const zhIds = new Set(next.zh.paragraphs.map((p) => p.id));
      const enIds = new Set(next.en.paragraphs.map((p) => p.id));
      return { ...next, alignments: purgeAlignments(next.alignments, zhIds, enIds) };
    }

    case 'deleteParagraph': {
      const nextDoc = removeParagraph(state[action.side], action.paragraphId);
      const zh = action.side === 'zh' ? nextDoc : state.zh;
      const en = action.side === 'en' ? nextDoc : state.en;
      const zhIds = new Set(zh.paragraphs.map((p) => p.id));
      const enIds = new Set(en.paragraphs.map((p) => p.id));
      return {
        ...state,
        zh,
        en,
        alignments: purgeAlignments(state.alignments, zhIds, enIds),
      };
    }

    case 'addParagraph': {
      const text = action.text.trim();
      if (!text) return state;
      return {
        ...state,
        [action.side]: addParagraph(state[action.side], action.side, text),
      };
    }

    case 'editParagraph':
      return {
        ...state,
        [action.side]: editParagraph(state[action.side], action.paragraphId, action.text),
      };

    case 'link': {
      if (
        state.alignments.some((a) => a.zhId === action.zhId || a.enId === action.enId)
      ) {
        return state;
      }
      const alignment: Alignment = {
        id: makeId('align'),
        zhId: action.zhId,
        enId: action.enId,
        status: 'pending',
        resolutions: {},
        note: '',
        createdAt: Date.now(),
      };
      return { ...state, alignments: [...state.alignments, alignment] };
    }

    case 'unlink':
      return {
        ...state,
        alignments: state.alignments.filter((a) => a.id !== action.alignmentId),
      };

    case 'setAlignmentStatus':
      return {
        ...state,
        alignments: state.alignments.map((a) =>
          a.id === action.alignmentId ? { ...a, status: action.status } : a,
        ),
      };

    case 'setResolution':
      return {
        ...state,
        alignments: state.alignments.map((a) =>
          a.id === action.alignmentId
            ? {
                ...a,
                resolutions: { ...a.resolutions, [action.checkType]: action.status },
              }
            : a,
        ),
      };

    case 'setNote':
      return {
        ...state,
        alignments: state.alignments.map((a) =>
          a.id === action.alignmentId ? { ...a, note: action.note } : a,
        ),
      };

    case 'replaceState':
      return action.state;

    case 'resetAll':
      return {
        zh: { ...EMPTY_DOC },
        en: { ...EMPTY_DOC },
        alignments: [],
      };

    default:
      return state;
  }
}
