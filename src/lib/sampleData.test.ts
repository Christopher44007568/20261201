import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { csvRowsToObjects, parseCsv, parseNdjson } from './parsers';
import { normalizeRows } from './normalize';
import { initialState, reducer } from '../state/store';
import { formatInstant } from './timeEngine';
import type { ImportSource, LogRecord } from '../types';

const sampleDir = join(process.cwd(), 'public', 'samples');

function loadSource(file: string, format: 'csv' | 'ndjson'): ImportSource {
  return {
    id: `src-${file}`,
    name: file,
    format,
    recordCount: 0,
    importedAt: 0,
  };
}

function loadAll(): LogRecord[] {
  const euSource = loadSource('eu-sensors.csv', 'csv');
  const eu = normalizeRows(
    csvRowsToObjects(parseCsv(readFileSync(join(sampleDir, euSource.name), 'utf8'))),
    euSource,
  );
  const usSource = loadSource('us-sensors.ndjson', 'ndjson');
  const us = normalizeRows(
    parseNdjson(readFileSync(join(sampleDir, usSource.name), 'utf8')),
    usSource,
  );
  const asiaSource = loadSource('asia-sensors.csv', 'csv');
  const asia = normalizeRows(
    csvRowsToObjects(parseCsv(readFileSync(join(sampleDir, asiaSource.name), 'utf8'))),
    asiaSource,
  );
  return [...eu, ...us, ...asia];
}

describe('内置示例数据满足验收口径', () => {
  const records = loadAll();

  it('覆盖至少三个时区', () => {
    const zones = new Set(
      records.map((r) => r.inferredZone).filter((z): z is string => z !== null),
    );
    expect(zones.size).toBeGreaterThanOrEqual(3);
    expect(zones).toContain('Europe/Berlin');
    expect(zones).toContain('America/New_York');
    expect(zones).toContain('Asia/Shanghai');
  });

  it('覆盖至少两次 DST 切换边界（缺口与回拨歧义同时存在）', () => {
    const gaps = records.filter((r) => r.status === 'gap');
    const ambiguous = records.filter((r) => r.status === 'ambiguous');
    expect(gaps.length).toBeGreaterThanOrEqual(2);
    expect(ambiguous.length).toBeGreaterThanOrEqual(2);
    const gapZones = new Set(gaps.map((r) => r.inferredZone));
    expect(gapZones.size).toBeGreaterThanOrEqual(2);
  });

  it('歧义/缺口/无法推断记录均未被自动改写', () => {
    for (const r of records) {
      if (r.status !== 'resolved') {
        expect(r.absoluteMs).toBeNull();
        expect(r.offsetMinutes).toBeNull();
        if (r.status === 'ambiguous' || r.status === 'gap') {
          expect(r.candidates.length).toBeGreaterThanOrEqual(2);
        } else {
          expect(r.status).toBe('unresolved');
        }
      }
    }
  });

  it('归一结果可追溯到原值与推断依据', () => {
    const resolved = records.filter((r) => r.status === 'resolved');
    expect(resolved.length).toBeGreaterThan(0);
    for (const r of resolved) {
      expect(r.raw.timestamp ?? Object.values(r.raw)[0]).toBeTruthy();
      expect(r.wallTimeRaw.length).toBeGreaterThan(0);
      expect(r.inferenceNote.length).toBeGreaterThan(0);
      expect(r.absoluteMs).not.toBeNull();
      expect(() => formatInstant(r.absoluteMs ?? 0, 'UTC')).not.toThrow();
    }
  });

  it('批量修正后可整体撤销，且撤销后原值与状态完全还原', () => {
    const sources = [
      loadSource('eu-sensors.csv', 'csv'),
      loadSource('us-sensors.ndjson', 'ndjson'),
      loadSource('asia-sensors.csv', 'csv'),
    ];
    let state = reducer(initialState, { type: 'import', sources, records });
    const beforeSnapshot = state.records.map((r) => ({
      id: r.id,
      status: r.status,
      absoluteMs: r.absoluteMs,
      rawTime: r.wallTimeRaw,
    }));

    const abnormalIds = state.records
      .filter((r) => r.status === 'ambiguous' || r.status === 'gap')
      .map((r) => r.id);
    expect(abnormalIds.length).toBeGreaterThanOrEqual(4);

    state = reducer(state, {
      type: 'batch-candidate',
      label: '集成测试批量修正',
      ids: abnormalIds,
      candidateIndex: 0,
      action: '批量采用第一候选',
    });
    expect(state.undoStack).toHaveLength(1);
    for (const id of abnormalIds) {
      const rec = state.records.find((r) => r.id === id);
      expect(rec?.status).toBe('resolved');
      expect(rec?.corrections.length).toBeGreaterThan(0);
    }

    state = reducer(state, { type: 'undo' });
    const restored = state.records.map((r) => ({
      id: r.id,
      status: r.status,
      absoluteMs: r.absoluteMs,
      rawTime: r.wallTimeRaw,
    }));
    expect(restored).toEqual(beforeSnapshot);
    expect(state.undoStack).toHaveLength(0);
  });
});
