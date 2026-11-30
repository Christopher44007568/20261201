import { describe, expect, it } from 'vitest';
import { initialState, reducer } from './store';
import { normalizeRows } from '../lib/normalize';
import type { ImportSource, LogRecord } from '../types';

const source: ImportSource = {
  id: 'src-1',
  name: 't.csv',
  format: 'csv',
  recordCount: 2,
  importedAt: 0,
};

function seed(): LogRecord[] {
  return normalizeRows(
    [
      {
        event_id: 'A',
        device_id: 'd1',
        device_profile: 'SENSOR-EU',
        region: 'Berlin',
        timestamp: '2026-10-25T02:15:00',
      },
      {
        event_id: 'B',
        device_id: 'd2',
        device_profile: 'SENSOR-US',
        region: 'NYC',
        timestamp: '2026-11-01T01:45:00',
      },
    ],
    source,
  );
}

describe('批量修正与整体撤销', () => {
  function must<T>(value: T | undefined): T {
    if (value === undefined) throw new Error('测试数据缺失');
    return value;
  }
  it('批量选择候选后可一次性撤销回快照', () => {
    const records = seed();
    expect(records.map((r) => r.status)).toEqual(['ambiguous', 'ambiguous']);

    let state = reducer(initialState, {
      type: 'import',
      sources: [source],
      records,
    });
    state = reducer(state, {
      type: 'batch-candidate',
      label: '批量采用第一候选（2 条）',
      ids: records.map((r) => r.id),
      candidateIndex: 0,
      action: '批量采用第一候选',
    });
    expect(state.records.every((r) => r.status === 'resolved')).toBe(true);
    expect(state.undoStack).toHaveLength(1);

    state = reducer(state, { type: 'undo' });
    expect(state.records.map((r) => r.status)).toEqual(['ambiguous', 'ambiguous']);
    expect(state.records.every((r) => r.absoluteMs === null)).toBe(true);
    expect(state.undoStack).toHaveLength(0);
  });

  it('多批修正支持逐级撤销', () => {
    const records = seed();
    let state = reducer(initialState, {
      type: 'import',
      sources: [source],
      records,
    });
    state = reducer(state, {
      type: 'batch-candidate',
      label: '第一批',
      ids: [must(records[0]).id],
      candidateIndex: 0,
      action: 'a',
    });
    state = reducer(state, {
      type: 'batch-candidate',
      label: '第二批',
      ids: [must(records[1]).id],
      candidateIndex: 1,
      action: 'b',
    });
    expect(state.undoStack).toHaveLength(2);

    state = reducer(state, { type: 'undo' });
    expect(must(state.records[0]).status).toBe('resolved');
    expect(must(state.records[1]).status).toBe('ambiguous');
  });
});
