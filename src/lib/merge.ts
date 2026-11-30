import type { MergeUnit, ThreeWayRow, VersionId } from './types';

let unitSequence = 0;

function nextUnitId(): string {
  unitSequence += 1;
  return `unit-${Date.now().toString(36)}-${unitSequence}`;
}

function pickDefaultText(row: ThreeWayRow, order: VersionId[]): string {
  for (const version of order) {
    const cell = row[version];
    if (cell) return cell.text;
  }
  return '';
}

/** 由三版本对齐行生成初始合并单元：一行一单元，默认文本按版本顺序取首个非空。 */
export function buildUnits(rows: ThreeWayRow[], order: VersionId[]): MergeUnit[] {
  return rows.map((row) => ({
    id: nextUnitId(),
    rowIds: [row.id],
    text: pickDefaultText(row, order),
    note: ''
  }));
}

/**
 * 版本顺序变化时重算默认文本；用户已手动编辑或已填写注记的单元保持不变。
 */
export function reorderDefaults(
  units: MergeUnit[],
  rowsById: Map<string, ThreeWayRow>,
  order: VersionId[],
  editedUnitIds: ReadonlySet<string>
): MergeUnit[] {
  return units.map((unit) => {
    if (editedUnitIds.has(unit.id) || unit.note.trim() !== '' || unit.rowIds.length > 1) {
      return unit;
    }
    const row = rowsById.get(unit.rowIds[0]);
    return row ? { ...unit, text: pickDefaultText(row, order) } : unit;
  });
}

/** 将相邻的多个单元组合为一个，文本以空行连接，注记同样合并。 */
export function combineUnits(units: MergeUnit[], ids: string[]): MergeUnit[] {
  const indexById = new Map(units.map((unit, index) => [unit.id, index]));
  const positions = ids
    .map((id) => indexById.get(id))
    .filter((index): index is number => index !== undefined)
    .sort((a, b) => a - b);
  if (positions.length < 2) return units;

  for (let i = 1; i < positions.length; i += 1) {
    if (positions[i] !== positions[i - 1] + 1) return units;
  }

  const selected = positions.map((index) => units[index]);
  const merged: MergeUnit = {
    id: nextUnitId(),
    rowIds: selected.flatMap((unit) => unit.rowIds),
    text: selected.map((unit) => unit.text).filter((text) => text !== '').join('\n\n'),
    note: selected.map((unit) => unit.note).filter((note) => note !== '').join('；')
  };

  const next = units.slice();
  next.splice(positions[0], positions.length, merged);
  return next;
}

/** 拆分组合单元，恢复为按对齐行一一对应的独立单元（保留已编辑文本）。 */
export function splitUnit(units: MergeUnit[], unitId: string): MergeUnit[] {
  const index = units.findIndex((unit) => unit.id === unitId);
  if (index === -1) return units;
  const target = units[index];
  if (target.rowIds.length <= 1) return units;

  const pieces: MergeUnit[] = target.rowIds.map((rowId, pieceIndex) => ({
    id: nextUnitId(),
    rowIds: [rowId],
    text: pieceIndex === 0 ? target.text : '',
    note: pieceIndex === 0 ? target.note : ''
  }));
  const next = units.slice();
  next.splice(index, 1, ...pieces);
  return next;
}

export function moveUnit(units: MergeUnit[], unitId: string, delta: -1 | 1): MergeUnit[] {
  const index = units.findIndex((unit) => unit.id === unitId);
  const target = index + delta;
  if (index === -1 || target < 0 || target >= units.length) return units;
  const next = units.slice();
  const [removed] = next.splice(index, 1);
  next.splice(target, 0, removed);
  return next;
}

export function updateUnitText(
  units: MergeUnit[],
  unitId: string,
  text: string
): MergeUnit[] {
  return units.map((unit) => (unit.id === unitId ? { ...unit, text } : unit));
}

export function updateUnitNote(
  units: MergeUnit[],
  unitId: string,
  note: string
): MergeUnit[] {
  return units.map((unit) => (unit.id === unitId ? { ...unit, note } : unit));
}
