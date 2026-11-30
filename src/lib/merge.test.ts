import { describe, expect, it } from 'vitest';
import { alignThreeWays } from './threeWay';
import { splitParagraphs } from './text';
import { SAMPLE_VERSIONS } from './sample';
import {
  buildUnits,
  combineUnits,
  moveUnit,
  reorderDefaults,
  splitUnit
} from './merge';
import { buildExport } from './exporter';

function sampleRows() {
  const paragraphs = SAMPLE_VERSIONS.map((version) => splitParagraphs(version.text));
  return alignThreeWays(paragraphs[0], paragraphs[1], paragraphs[2]).rows;
}

describe('buildUnits', () => {
  it('一行一单元，默认文本按版本顺序优先取高优先级非空段落', () => {
    const rows = sampleRows();
    const units = buildUnits(rows, ['v3', 'v2', 'v1']);
    expect(units).toHaveLength(rows.length);
    const lastRow = rows[rows.length - 1];
    const lastUnit = units[units.length - 1];
    expect(lastUnit.text).toBe(lastRow.v3?.text);
  });

  it('切换顺序后未编辑单元更新默认文本，已编辑单元保持不变', () => {
    const rows = sampleRows();
    const rowsById = new Map(rows.map((row) => [row.id, row]));
    const units = buildUnits(rows, ['v1', 'v2', 'v3']);
    const edited = new Set<string>([units[0].id]);
    const originalFirst = units[0].text;
    const reordered = reorderDefaults(units, rowsById, ['v3', 'v2', 'v1'], edited);
    expect(reordered[0].text).toBe(originalFirst);
    expect(reordered[1].text).not.toBe(units[1].text);
  });
});

describe('combineUnits / splitUnit', () => {
  it('只允许组合相邻单元并可还原行数', () => {
    const rows = sampleRows();
    const units = buildUnits(rows, ['v1', 'v2', 'v3']);
    const rejected = combineUnits(units, [units[0].id, units[2].id]);
    expect(rejected).toBe(units);

    const combined = combineUnits(units, [units[0].id, units[1].id]);
    expect(combined).toHaveLength(units.length - 1);
    expect(combined[0].rowIds).toHaveLength(2);

    const restored = splitUnit(combined, combined[0].id);
    expect(restored).toHaveLength(units.length);
    expect(restored[0].rowIds).toEqual([rows[0].id]);
  });
});

describe('moveUnit', () => {
  it('边界外移动返回原数组', () => {
    const rows = sampleRows();
    const units = buildUnits(rows, ['v1', 'v2', 'v3']);
    expect(moveUnit(units, units[0].id, -1)).toBe(units);
    const moved = moveUnit(units, units[0].id, 1);
    expect(moved[1].id).toBe(units[0].id);
  });
});

describe('buildExport', () => {
  it('合并稿与注记清单序号逐段对应且来源可回溯', () => {
    const rows = sampleRows();
    let units = buildUnits(rows, ['v3', 'v2', 'v1']);
    units = combineUnits(units, [units[0].id, units[1].id]);
    units = units.map((unit, index) =>
      index === 0 ? { ...unit, note: '合并前两段的说明' } : unit
    );

    const bundle = buildExport(rows, units, SAMPLE_VERSIONS, ['v3', 'v2', 'v1']);
    const headingCount = (bundle.markdown.match(/^## 第 /gm) ?? []).length;
    const noteCount = (bundle.notesMarkdown.match(/^### 第 /gm) ?? []).length;
    expect(headingCount).toBe(units.length);
    expect(noteCount).toBe(units.length);
    expect(bundle.markdown).toContain('合并前两段的说明');

    const payload = JSON.parse(bundle.json);
    expect(payload.units).toHaveLength(units.length);
    expect(payload.units[0].sourceRows).toHaveLength(2);
    expect(payload.units.map((unit: { seq: number }) => unit.seq)).toEqual(
      units.map((_, index) => index + 1)
    );
  });
});
