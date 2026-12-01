import { useLayoutEffect, useMemo, useState } from 'react';
import type { Measurement } from '../pagination/measure';
import { measureRows } from '../pagination/measure';
import { buildBlocks } from '../pagination/blocks';
import { assembleResult, computeGeometry } from '../pagination/paginate';
import type { PageSettings, PaginationResult, TableDataset } from '../types';

const EMPTY_RESULT: PaginationResult = {
  pages: [],
  blocks: [],
  pageWidthPx: 0,
  pageHeightPx: 0,
  usableHeightPx: 0,
  headerHeightPx: 0,
};

export function usePagination(
  dataset: TableDataset,
  settings: PageSettings,
  pinnedRowIds: ReadonlySet<string>,
): { result: PaginationResult; measuring: boolean } {
  const geometry = useMemo(() => computeGeometry(settings), [settings]);
  const [measurement, setMeasurement] = useState<Measurement | null>(null);

  useLayoutEffect(() => {
    if (dataset.rows.length === 0) {
      setMeasurement({ rowHeights: new Map(), headerHeightPx: 0 });
      return;
    }
    const next = measureRows(dataset, settings, geometry.usableWidthPx);
    setMeasurement(next);
  }, [dataset, settings, geometry.usableWidthPx]);

  const result = useMemo<PaginationResult>(() => {
    if (!measurement || dataset.rows.length === 0) {
      return EMPTY_RESULT;
    }
    const blocks = buildBlocks(
      { rows: dataset.rows, rowHeights: measurement.rowHeights, pinnedRowIds },
      geometry.usableHeightPx,
    );
    return assembleResult(settings, blocks, measurement.headerHeightPx);
  }, [measurement, dataset, settings, pinnedRowIds, geometry.usableHeightPx]);

  return { result, measuring: measurement === null };
}
