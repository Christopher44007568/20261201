// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { mergerStore } from './store';
import { buildExport } from './exporter';

afterEach(() => {
  localStorage.clear();
});

describe('mergerStore 集成流', () => {
  it('加载示例后完成三版本对齐，移动不被判为重写', () => {
    mergerStore.loadSample();
    const state = get(mergerStore);
    expect(state.alignment.rows.length).toBeGreaterThanOrEqual(5);
    expect(state.units).toHaveLength(state.alignment.rows.length);

    const hasMove = state.alignment.rows.some(
      (row) => row.change12 === 'moved' || row.change12 === 'moved-modified'
    );
    expect(hasMove).toBe(true);
    const rewrittenAsAddDelete = state.alignment.rows.filter(
      (row) =>
        (row.v1 !== null || row.v2 !== null) &&
        (row.change12 === 'added' || row.change12 === 'deleted')
    );
    expect(rewrittenAsAddDelete.length).toBe(0);
  });

  it('编辑、组合、调序后导出与注记逐段对应，并写入 localStorage', () => {
    mergerStore.loadSample();
    let state = get(mergerStore);
    const firstTwo = state.units.slice(0, 2).map((unit) => unit.id);
    mergerStore.combine(firstTwo);
    mergerStore.setUnitNote(get(mergerStore).units[0].id, '测试注记');
    mergerStore.move(get(mergerStore).units[0].id, 1);

    state = get(mergerStore);
    expect(localStorage.getItem('preface-merger:project:v1')).not.toBeNull();

    const bundle = buildExport(
      state.alignment.rows,
      state.units,
      state.versions,
      state.order
    );
    const mergedHeadings = (bundle.markdown.match(/^## 第 (\d+) 段/gm) ?? []).length;
    const noteHeadings = (bundle.notesMarkdown.match(/^### 第 (\d+) 段/gm) ?? []).length;
    expect(mergedHeadings).toBe(state.units.length);
    expect(noteHeadings).toBe(state.units.length);
    expect(bundle.markdown).toContain('测试注记');

    const payload = JSON.parse(bundle.json);
    const sequence = payload.units.map((unit: { seq: number }) => unit.seq);
    expect(sequence).toEqual(state.units.map((_, index) => index + 1));
    const movedUnit = payload.units.find(
      (unit: { note: string }) => unit.note === '测试注记'
    );
    expect(movedUnit.seq).toBe(2);
    expect(movedUnit.sourceRows.length).toBe(2);
  });

  it('切换版本顺序会改变未编辑单元的默认文本', () => {
    mergerStore.loadSample();
    const before = get(mergerStore).units[0].text;
    mergerStore.setOrder(['v3', 'v2', 'v1']);
    const after = get(mergerStore).units[0].text;
    expect(after).not.toBe(before);
  });
});
