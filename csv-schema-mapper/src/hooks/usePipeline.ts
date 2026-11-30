import { useMemo } from 'react';
import { runPipeline } from '../engine/pipeline';
import type { PipelineConfig, Table } from '../engine/types';

export interface PipelineState {
  result: ReturnType<typeof runPipeline> | null;
}

/** Recomputes purely from (table, config): same inputs always yield the same result. */
export function usePipeline(table: Table | null, config: PipelineConfig) {
  return useMemo(() => {
    if (!table) {
      return null;
    }
    return runPipeline(table, config);
  }, [table, config]);
}
