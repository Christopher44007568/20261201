import type { Step, StepType } from './types';

let counter = 0;

/** ID generation is isolated here; it never participates in data processing. */
export function createStepId(type: StepType): string {
  counter += 1;
  return `${type}-${Date.now().toString(36)}-${counter}`;
}

export function createStep(type: StepType): Step {
  const id = createStepId(type);
  switch (type) {
    case 'rename':
      return { id, type, name: '重命名列', enabled: true, sourceColumn: '', targetColumn: '' };
    case 'split':
      return {
        id,
        type,
        name: '拆分列',
        enabled: true,
        sourceColumn: '',
        targetColumns: ['', ''],
        delimiter: ',',
        restIntoLast: true,
        removeSource: false,
      };
    case 'concat':
      return {
        id,
        type,
        name: '拼接列',
        enabled: true,
        sourceColumns: ['', ''],
        targetColumn: '',
        separator: ' ',
        skipEmpty: true,
        removeSources: false,
      };
    case 'enum':
      return {
        id,
        type,
        name: '枚举归一',
        enabled: true,
        sourceColumn: '',
        targetColumn: '',
        mappings: [{ from: '', to: '' }],
        fallback: '',
        ignoreCase: false,
        removeSource: false,
      };
    case 'dropEmpty':
      return {
        id,
        type,
        name: '剔除空行',
        enabled: true,
        columns: [],
        trimWhitespace: true,
      };
  }
}
