import { describe, expect, it } from 'vitest';
import { parseCsv, toCsv } from '../src/engine/csv';
import { parseConfig, serializeConfig } from '../src/engine/config';
import { runPipeline, stableSignature } from '../src/engine/pipeline';
import type { PipelineConfig, Table } from '../src/engine/types';

const source: Table = parseCsv(
  [
    'full_name,score_raw,grade,email',
    'Alice Wang,90,A,alice@example.com',
    'Bob Li,,b,bob@example.com',
    'Carol Zhang,75,a,',
    ',88,,',
  ].join('\r\n') + '\r\n',
);

function config(): PipelineConfig {
  return {
    version: 1,
    steps: [
      { id: 's1', type: 'split', name: '拆分姓名', enabled: true, sourceColumn: 'full_name', targetColumns: ['first_name', 'last_name'], delimiter: ' ', restIntoLast: true, removeSource: true },
      { id: 's2', type: 'enum', name: '等级归一', enabled: true, sourceColumn: 'grade', targetColumn: 'grade_norm', mappings: [{ from: 'A', to: '优' }, { from: 'B', to: '良' }], fallback: '未知', ignoreCase: true, removeSource: true },
      { id: 's3', type: 'concat', name: '拼接联系人', enabled: true, sourceColumns: ['first_name', 'email'], targetColumn: 'contact', separator: ' / ', skipEmpty: true, removeSources: false },
      { id: 's4', type: 'rename', name: '重命名分数', enabled: true, sourceColumn: 'score_raw', targetColumn: 'score' },
      { id: 's5', type: 'dropEmpty', name: '剔除空分', enabled: true, columns: ['score'], trimWhitespace: true },
    ],
  };
}

describe('runPipeline transformations', () => {
  it('applies all step types in order with correct affected counts', () => {
    const result = runPipeline(source, config());
    expect(result.hasErrors).toBe(false);
    const counts = result.steps.map((step) => step.affectedRows);
    expect(counts).toEqual([4, 4, 3, 4, 1]);

    const finalTable = result.final;
    expect(finalTable.columns).toEqual(['score', 'email', 'first_name', 'last_name', 'grade_norm', 'contact']);
    expect(finalTable.rows).toHaveLength(3);
    expect(finalTable.rows[0]).not.toHaveProperty('full_name');
    expect(finalTable.rows[0]).not.toHaveProperty('grade');
    expect(finalTable.rows[0].first_name).toBe('Alice');
    expect(finalTable.rows[0].grade_norm).toBe('优');
    expect(finalTable.rows[1].grade_norm).toBe('优');
    expect(finalTable.rows[2].grade_norm).toBe('未知');
    expect(finalTable.rows[0].contact).toBe('Alice / alice@example.com');
    expect(finalTable.rows[1].contact).toBe('Carol');
    expect(finalTable.rows[2].contact).toBe('');
  });

  it('reports real before/after examples per step, including dropped rows', () => {
    const result = runPipeline(source, config());
    const split = result.steps[0];
    expect(split.examples[0].before.full_name).toBe('Alice Wang');
    expect(split.examples[0].after.first_name).toBe('Alice');
    expect(split.examples[0].after.last_name).toBe('Wang');

    const drop = result.steps[4];
    expect(drop.examples).toHaveLength(1);
    expect(drop.examples[0].after).toEqual({});
    expect(drop.examples[0].before.score).toBe('');
  });

  it('is deterministic: repeated runs and CSV round-trips produce identical output', () => {
    const cfg = config();
    const first = runPipeline(source, cfg).final;
    const second = runPipeline(source, cfg).final;
    expect(stableSignature(second)).toBe(stableSignature(first));

    const reloaded = parseCsv(toCsv(source));
    const third = runPipeline(reloaded, cfg).final;
    expect(stableSignature(third)).toBe(stableSignature(first));
  });

  it('survives config save -> load without changing results', () => {
    const cfg = config();
    const restored = parseConfig(JSON.parse(serializeConfig(cfg)));
    const a = stableSignature(runPipeline(source, cfg).final);
    const b = stableSignature(runPipeline(source, restored).final);
    expect(b).toBe(a);
  });

  it('isolates a failing step, keeps the pipeline running, and recovers when disabled', () => {
    const cfg = config();
    cfg.steps[1] = { ...cfg.steps[1], sourceColumn: 'missing_column' } as typeof cfg.steps[number];

    const broken = runPipeline(source, cfg);
    expect(broken.hasErrors).toBe(true);
    const failedStep = broken.steps[1];
    expect(failedStep.status).toBe('error');
    expect(failedStep.error).toContain('不存在');
    expect(failedStep.output).toBe(failedStep.input);
    // Later steps still execute against the passed-through table.
    expect(broken.steps[2].status).toBe('success');

    cfg.steps[1] = { ...cfg.steps[1], enabled: false };
    const recovered = runPipeline(source, cfg);
    expect(recovered.hasErrors).toBe(false);
    expect(recovered.steps[1].status).toBe('disabled');
    expect(recovered.final.rows).toHaveLength(3);
  });

  it('rejects structurally invalid config files', () => {
    expect(() => parseConfig({ steps: [{ type: 'nope' }] })).toThrow(/类型无效/);
    expect(() => parseConfig({})).toThrow(/steps/);
  });

  it('split without remove-source keeps the original column', () => {
    const cfg: PipelineConfig = {
      version: 1,
      steps: [
        { id: 'x', type: 'split', name: 's', enabled: true, sourceColumn: 'full_name', targetColumns: ['first_name', 'last_name'], delimiter: ' ', restIntoLast: false, removeSource: false },
      ],
    };
    const result = runPipeline(source, cfg);
    expect(result.final.columns).toContain('full_name');
    expect(result.final.rows[0].last_name).toBe('Wang');
  });
});
