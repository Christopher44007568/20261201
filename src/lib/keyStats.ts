import type {
  CandidateKey,
  CsvTable,
  JoinEstimate,
  KeyEvaluation,
  MultiplicityBucket,
  TableKeyProfile,
} from './types';

const SEP = '';

export function isBlank(value: string | undefined): boolean {
  return value === undefined || value.trim() === '';
}

export function buildKeyCounts(
  table: CsvTable,
  columns: string[],
): { counts: Map<string, number>; nullKeyRows: number; blankComponentRows: number } {
  const indexes = columns.map((c) => table.headers.indexOf(c));
  const counts = new Map<string, number>();
  let nullKeyRows = 0;
  let blankComponentRows = 0;
  for (const row of table.rows) {
    const parts = indexes.map((idx) => (idx < 0 ? undefined : row[idx]));
    if (parts.some((p) => p === undefined)) {
      nullKeyRows += 1;
      continue;
    }
    if (parts.some((p) => isBlank(p))) {
      blankComponentRows += 1;
      nullKeyRows += 1;
      continue;
    }
    const key = parts.map((p) => p!.trim()).join(SEP);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return { counts, nullKeyRows, blankComponentRows };
}

const BUCKET_DEFS: Array<{ label: string; min: number; max: number | null }> = [
  { label: '1（唯一）', min: 1, max: 1 },
  { label: '2', min: 2, max: 2 },
  { label: '3-5', min: 3, max: 5 },
  { label: '6-10', min: 6, max: 10 },
  { label: '11+', min: 11, max: null },
];

export function profileTable(table: CsvTable, columns: string[]): TableKeyProfile {
  const { counts, nullKeyRows, blankComponentRows } = buildKeyCounts(table, columns);
  const validRows = table.rows.length - nullKeyRows;
  let uniqueKeyRows = 0;
  let duplicateKeyRows = 0;
  let duplicateGroups = 0;
  let maxMultiplicity = 0;
  const bucketKeyCounts = BUCKET_DEFS.map(() => 0);
  const bucketRowCounts = BUCKET_DEFS.map(() => 0);
  for (const count of counts.values()) {
    if (count > maxMultiplicity) maxMultiplicity = count;
    if (count === 1) {
      uniqueKeyRows += 1;
    } else {
      duplicateKeyRows += count;
      duplicateGroups += 1;
    }
    const bi = BUCKET_DEFS.findIndex((b) => count >= b.min && (b.max === null || count <= b.max));
    if (bi >= 0) {
      bucketKeyCounts[bi]! += 1;
      bucketRowCounts[bi]! += count;
    }
  }
  const buckets: MultiplicityBucket[] = BUCKET_DEFS.map((def, i) => ({
    label: def.label,
    min: def.min,
    max: def.max,
    keyCount: bucketKeyCounts[i]!,
    rowCount: bucketRowCounts[i]!,
  }));
  return {
    rowCount: table.rows.length,
    nullKeyRows,
    blankComponentRows,
    distinctKeys: counts.size,
    uniqueKeyRows,
    duplicateKeyRows,
    duplicateGroups,
    uniquenessRate: validRows === 0 ? 0 : uniqueKeyRows / validRows,
    maxMultiplicity,
    buckets,
  };
}

export function estimateJoin(
  left: CsvTable,
  right: CsvTable,
  key: CandidateKey,
): JoinEstimate {
  const leftCounts = buildKeyCounts(left, key.leftColumns).counts;
  const rightCounts = buildKeyCounts(right, key.rightColumns).counts;
  let matchedKeys = 0;
  let estimatedJoinRows = 0;
  let leftOrphanRows = 0;
  let rightOrphanRows = 0;
  let maxPairFanout = 0;
  let manyToManyKeys = 0;
  for (const [k, lc] of leftCounts) {
    const rc = rightCounts.get(k);
    if (rc === undefined) {
      leftOrphanRows += lc;
    } else {
      matchedKeys += 1;
      const fanout = lc * rc;
      estimatedJoinRows += fanout;
      if (fanout > maxPairFanout) maxPairFanout = fanout;
      if (lc > 1 && rc > 1) manyToManyKeys += 1;
    }
  }
  for (const [k, rc] of rightCounts) {
    if (!leftCounts.has(k)) {
      rightOrphanRows += rc;
    }
  }
  const leftOnlyKeys = leftCounts.size - matchedKeys;
  const rightOnlyKeys = rightCounts.size - matchedKeys;
  return {
    matchedKeys,
    leftOnlyKeys,
    rightOnlyKeys,
    leftOrphanRows,
    rightOrphanRows,
    estimatedJoinRows,
    amplificationVsLeft: left.rows.length === 0 ? 0 : estimatedJoinRows / left.rows.length,
    amplificationVsRight: right.rows.length === 0 ? 0 : estimatedJoinRows / right.rows.length,
    maxPairFanout,
    manyToManyKeys,
  };
}

export function evaluateKey(left: CsvTable, right: CsvTable, key: CandidateKey): KeyEvaluation {
  return {
    key,
    left: profileTable(left, key.leftColumns),
    right: profileTable(right, key.rightColumns),
    join: estimateJoin(left, right, key),
  };
}
