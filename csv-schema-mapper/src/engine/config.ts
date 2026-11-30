import type { PipelineConfig, Step, StepType } from './types';

export const CONFIG_VERSION = 1 as const;

const STEP_TYPES: readonly StepType[] = ['rename', 'split', 'concat', 'enum', 'dropEmpty'];

/**
 * Parse an untrusted JSON value into a pipeline config.
 * Structural validation only — column existence is checked at run time so a
 * config can be loaded before (or without) its source CSV.
 */
export function parseConfig(json: unknown): PipelineConfig {
  if (typeof json !== 'object' || json === null) {
    throw new Error('配置文件根节点必须是对象');
  }
  const root = json as Record<string, unknown>;
  const rawSteps = root.steps;
  if (!Array.isArray(rawSteps)) {
    throw new Error('配置缺少 steps 数组');
  }

  const steps = rawSteps.map((raw, index) => parseStep(raw, index));
  return { version: 1, steps };
}

function parseStep(raw: unknown, index: number): Step {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error(`第 ${index + 1} 个步骤不是对象`);
  }
  const record = raw as Record<string, unknown>;
  const type = record.type;
  if (typeof type !== 'string' || !STEP_TYPES.includes(type as StepType)) {
    throw new Error(`第 ${index + 1} 个步骤类型无效: ${String(type)}`);
  }
  const stepType = type as StepType;
  const id = typeof record.id === 'string' && record.id ? record.id : `${type}-restored-${index}`;
  const name = typeof record.name === 'string' ? record.name : `步骤 ${index + 1}`;
  const enabled = record.enabled !== false;
  const base = { id, name, enabled };

  const text = (value: unknown): string => (typeof value === 'string' ? value : '');
  const textArray = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

  switch (stepType) {
    case 'rename':
      return { ...base, type: stepType, sourceColumn: text(record.sourceColumn), targetColumn: text(record.targetColumn) };
    case 'split':
      return {
        ...base,
        type: stepType,
        sourceColumn: text(record.sourceColumn),
        targetColumns: textArray(record.targetColumns).length
          ? textArray(record.targetColumns)
          : ['', ''],
        delimiter: text(record.delimiter) || ',',
        restIntoLast: record.restIntoLast !== false,
        removeSource: record.removeSource === true,
      };
    case 'concat':
      return {
        ...base,
        type: stepType,
        sourceColumns: textArray(record.sourceColumns).length ? textArray(record.sourceColumns) : ['', ''],
        targetColumn: text(record.targetColumn),
        separator: typeof record.separator === 'string' ? record.separator : ' ',
        skipEmpty: record.skipEmpty !== false,
        removeSources: record.removeSources === true,
      };
    case 'enum':
      return {
        ...base,
        type: stepType,
        sourceColumn: text(record.sourceColumn),
        targetColumn: text(record.targetColumn),
        mappings: parseMappings(record.mappings),
        fallback: text(record.fallback),
        ignoreCase: record.ignoreCase === true,
        removeSource: record.removeSource === true,
      };
    case 'dropEmpty':
      return {
        ...base,
        type: stepType,
        columns: textArray(record.columns),
        trimWhitespace: record.trimWhitespace !== false,
      };
  }
}

function parseMappings(value: unknown): { from: string; to: string }[] {
  if (!Array.isArray(value) || value.length === 0) {
    return [{ from: '', to: '' }];
  }
  return value
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item) => ({
      from: typeof item.from === 'string' ? item.from : '',
      to: typeof item.to === 'string' ? item.to : '',
    }));
}

export function serializeConfig(config: PipelineConfig): string {
  return JSON.stringify({ version: CONFIG_VERSION, steps: config.steps }, null, 2);
}
