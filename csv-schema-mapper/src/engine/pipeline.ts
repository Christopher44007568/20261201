import type {
  PipelineConfig,
  PipelineResult,
  Step,
  StepExample,
  StepResult,
  Table,
} from './types';
import { rowsEqual } from './columns';
import { applyConcat, applyDropEmpty, applyEnum, applyRename, applySplit } from './steps';

export const DEFAULT_EXAMPLE_LIMIT = 5;

function runStep(step: Step, input: Table): Omit<StepResult, 'stepId' | 'status'> {
  switch (step.type) {
    case 'rename':
      return transformWithExamples(step.type, input, applyRename(input, step));
    case 'split':
      return transformWithExamples(step.type, input, applySplit(input, step));
    case 'concat':
      return transformWithExamples(step.type, input, applyConcat(input, step));
    case 'enum':
      return transformWithExamples(step.type, input, applyEnum(input, step));
    case 'dropEmpty':
      return transformWithExamples(step.type, input, applyDropEmpty(input, step));
  }
}

interface TransformOutput {
  table: Table;
  changedIndexes: number[];
}

function transformWithExamples(
  stepType: Step['type'],
  input: Table,
  output: TransformOutput,
  limit: number = DEFAULT_EXAMPLE_LIMIT,
): Omit<StepResult, 'stepId' | 'status'> {
  const examples: StepExample[] = output.changedIndexes.slice(0, limit).map((rowIndex) =>
    stepType === 'dropEmpty'
      ? { rowIndex, before: { ...input.rows[rowIndex] }, after: {} }
      : { rowIndex, before: { ...input.rows[rowIndex] }, after: { ...output.table.rows[rowIndex] } },
  );

  return {
    input,
    output: output.table,
    affectedRows: output.changedIndexes.length,
    examples,
  };
}

/**
 * Execute every step in order. A failing step does not abort the pipeline:
 * its input is passed through unchanged so later steps can still be evaluated,
 * and the user can disable the offending step and recompute.
 */
export function runPipeline(initial: Table, config: PipelineConfig): PipelineResult {
  let current: Table = initial;
  const results: StepResult[] = [];
  let hasErrors = false;

  for (const step of config.steps) {
    if (!step.enabled) {
      results.push({
        stepId: step.id,
        status: 'disabled',
        input: current,
        output: current,
        affectedRows: 0,
        examples: [],
      });
      continue;
    }

    try {
      const outcome = runStep(step, current);
      results.push({ stepId: step.id, status: 'success', ...outcome });
      current = outcome.output;
    } catch (error) {
      hasErrors = true;
      results.push({
        stepId: step.id,
        status: 'error',
        input: current,
        output: current,
        affectedRows: 0,
        error: error instanceof Error ? error.message : String(error),
        examples: [],
      });
    }
  }

  return { steps: results, final: current, hasErrors };
}

/** Convenience helper used by tests and the UI to compare full runs. */
export function stableSignature(table: Table): string {
  const header = table.columns.join('');
  const body = table.rows.map((row) => table.columns.map((column) => row[column] ?? '').join('')).join('');
  return `${header}${body}`;
}

export { rowsEqual };
