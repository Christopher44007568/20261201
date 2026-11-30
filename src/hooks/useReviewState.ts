import { useEffect, useMemo, useReducer, useRef } from 'react';
import { INITIAL_STATE, reducer } from '../lib/reducer';
import { loadState, saveState } from '../lib/storage';
import { buildAlignmentViews, summarize, unalignedParagraphs } from '../lib/selectors';

export function useReviewState() {
  const [state, dispatch] = useReducer(reducer, INITIAL_STATE, (initial) => {
    return loadState() ?? initial;
  });
  const firstRun = useRef(true);

  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
    }
    saveState(state);
  }, [state]);

  const derived = useMemo(
    () => ({
      views: buildAlignmentViews(state),
      summary: summarize(state),
      zhUnaligned: unalignedParagraphs(state, 'zh'),
      enUnaligned: unalignedParagraphs(state, 'en'),
    }),
    [state],
  );

  return { state, dispatch, ...derived };
}
