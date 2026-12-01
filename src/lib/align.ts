import type {
  AlignedRecord,
  AlignmentResult,
  AlignSettings,
  DuplicateGroup,
  FieldChange,
  PairDiff,
  RawRow,
  Round,
} from './types';

export function buildKeyParts(round: Pick<Round, 'idColumn' | 'itemColumn'>, row: RawRow): string[] {
  const facilityId = row.values[round.idColumn] ?? '';
  if (round.itemColumn) {
    return [facilityId, row.values[round.itemColumn] ?? ''];
  }
  return [facilityId];
}

export function serializeKey(parts: string[]): string {
  return JSON.stringify(parts);
}

export function keyLabel(parts: string[]): string {
  return parts.map((p) => (p === '' ? '（空）' : p)).join(' / ');
}

export function detectDuplicates(
  rows: RawRow[],
  idColumn: string,
  itemColumn: string | null,
): DuplicateGroup[] {
  const groups = new Map<string, { keyParts: string[]; rows: RawRow[] }>();
  for (const row of rows) {
    const keyParts = buildKeyParts({ idColumn, itemColumn }, row);
    const key = serializeKey(keyParts);
    const existing = groups.get(key);
    if (existing) {
      existing.rows.push(row);
    } else {
      groups.set(key, { keyParts, rows: [row] });
    }
  }
  return [...groups.entries()]
    .filter(([, group]) => group.rows.length > 1)
    .map(([key, group]) => ({ key, keyParts: group.keyParts, rows: group.rows }));
}

/** 设施编号为空的行无法参与对齐，返回需要在 UI 警告的行号 */
export function findEmptyKeyRows(round: Pick<Round, 'rows' | 'idColumn'>): number[] {
  return round.rows
    .filter((row) => (row.values[round.idColumn] ?? '').trim() === '')
    .map((row) => row.rowIndex);
}

/** 轮次中是否仍存在阻止自动对齐的未解决重复键 */
export function isRoundBlocked(round: Round): boolean {
  return round.duplicateGroups.some((group) => round.resolutions[group.key] === undefined);
}

/** 去掉重复键中未被选中的行，返回参与自动对齐的行 */
export function effectiveRows(round: Round): RawRow[] {
  if (round.duplicateGroups.length === 0) return round.rows;
  const skipped = new Set<number>();
  for (const group of round.duplicateGroups) {
    const chosen = round.resolutions[group.key];
    group.rows.forEach((row) => {
      if (row.rowIndex !== chosen) skipped.add(row.rowIndex);
    });
  }
  return round.rows.filter((row) => !skipped.has(row.rowIndex));
}

function rowMap(round: Round): Map<string, { parts: string[]; row: RawRow }> {
  const map = new Map<string, { parts: string[]; row: RawRow }>();
  for (const row of effectiveRows(round)) {
    const parts = buildKeyParts(round, row);
    map.set(serializeKey(parts), { parts, row });
  }
  return map;
}

function isContradiction(field: string, prev: string, next: string, settings: AlignSettings): boolean {
  if (settings.immutableFields.includes(field) && prev !== next) return true;
  if (
    settings.statusColumn &&
    field === settings.statusColumn &&
    settings.terminalStatuses.includes(prev) &&
    settings.revertedStatuses.includes(next)
  ) {
    return true;
  }
  return false;
}

export function diffRounds(prev: Round, next: Round, settings: AlignSettings): PairDiff[] {
  const prevMap = rowMap(prev);
  const nextMap = rowMap(next);
  const allKeys = new Set<string>([...prevMap.keys(), ...nextMap.keys()]);
  const keyFields = new Set([prev.idColumn, next.idColumn, prev.itemColumn, next.itemColumn]);
  const diffs: PairDiff[] = [];

  for (const key of [...allKeys].sort()) {
    const left = prevMap.get(key) ?? null;
    const right = nextMap.get(key) ?? null;
    const keyParts = right?.parts ?? left?.parts ?? [];

    if (!left && right) {
      diffs.push({
        key,
        keyParts,
        kind: 'added',
        fields: [],
        hasContradiction: false,
        prevRow: null,
        nextRow: right.row,
      });
      continue;
    }
    if (left && !right) {
      diffs.push({
        key,
        keyParts,
        kind: 'removed',
        fields: [],
        hasContradiction: false,
        prevRow: left.row,
        nextRow: null,
      });
      continue;
    }
    if (!left || !right) continue;

    const fields: FieldChange[] = [];
    const fieldNames = [...new Set([...prev.headers, ...next.headers])];
    for (const field of fieldNames) {
      if (keyFields.has(field)) continue;
      const prevValue = left.row.values[field] ?? '';
      const nextValue = right.row.values[field] ?? '';
      if (prevValue === nextValue) continue;
      fields.push({
        field,
        prev: prevValue,
        next: nextValue,
        contradiction: isContradiction(field, prevValue, nextValue, settings),
      });
    }
    diffs.push({
      key,
      keyParts,
      kind: fields.length > 0 ? 'changed' : 'unchanged',
      fields,
      hasContradiction: fields.some((change) => change.contradiction),
      prevRow: left.row,
      nextRow: right.row,
    });
  }
  return diffs;
}

export function alignRounds(rounds: Round[], settings: AlignSettings): AlignmentResult {
  const blockedRoundIds = rounds.filter(isRoundBlocked).map((round) => round.id);
  const active = rounds.filter((round) => !isRoundBlocked(round));
  const activeRoundIds = active.map((round) => round.id);
  const records = new Map<string, AlignedRecord>();

  active.forEach((round) => {
    for (const row of effectiveRows(round)) {
      const keyParts = buildKeyParts(round, row);
      const key = serializeKey(keyParts);
      const existing = records.get(key);
      if (existing) {
        existing.byRound[round.id] = row;
        existing.lastRoundId = round.id;
      } else {
        records.set(key, {
          key,
          keyParts,
          facilityId: keyParts[0] ?? '',
          item: keyParts.length > 1 ? keyParts[1] : null,
          byRound: Object.fromEntries(activeRoundIds.map((id) => [id, null])),
          firstRoundId: round.id,
          lastRoundId: round.id,
        });
        records.get(key)!.byRound[round.id] = row;
      }
    }
  });

  const pairDiffs: Record<string, PairDiff[]> = {};
  for (let i = 0; i < active.length - 1; i += 1) {
    pairDiffs[`${active[i].id}->${active[i + 1].id}`] = diffRounds(active[i], active[i + 1], settings);
  }

  return {
    blockedRoundIds,
    records: [...records.values()].sort((a, b) => a.key.localeCompare(b.key, 'zh-Hans-CN')),
    pairDiffs,
    activeRoundIds,
  };
}

export function noteKey(pairKey: string, recordKey: string, field: string): string {
  return `${pairKey}||${recordKey}||${field}`;
}
