import type {
  CatalogRules,
  MissingPagesRule,
  NamingConflictConfig,
} from './types.js';

export class RuleParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RuleParseError';
  }
}

function asObject(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new RuleParseError(`${label} 必须是 JSON 对象。`);
  }
  return value as Record<string, unknown>;
}

function optionalStringArray(value: unknown, label: string): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new RuleParseError(`${label} 必须是字符串数组。`);
  }
  return value;
}

function parseMissingRule(value: unknown, index: number): MissingPagesRule {
  const item = asObject(value, `checks.missingPages.rules[${index}]`);
  if (typeof item.id !== 'string' || !item.id.trim()) {
    throw new RuleParseError(`缺页规则 ${index + 1} 缺少 id。`);
  }
  if (typeof item.directory !== 'string') {
    throw new RuleParseError(`缺页规则 ${item.id} 缺少 directory。`);
  }
  if (typeof item.pattern !== 'string') {
    throw new RuleParseError(`缺页规则 ${item.id} 缺少 pattern。`);
  }
  if (!Number.isInteger(item.start) || !Number.isInteger(item.end)) {
    throw new RuleParseError(`缺页规则 ${item.id} 的 start/end 必须是整数。`);
  }
  const start = item.start as number;
  const end = item.end as number;
  if (start < 0 || end < start) {
    throw new RuleParseError(`缺页规则 ${item.id} 的页码范围无效。`);
  }
  return {
    id: item.id,
    directory: item.directory,
    pattern: item.pattern,
    start,
    end,
    extensions: optionalStringArray(item.extensions, `缺页规则 ${item.id} 的 extensions`),
  };
}

function parseNaming(value: unknown): NamingConflictConfig {
  const item = asObject(value, 'checks.namingConflicts');
  return {
    enabled: item.enabled !== false,
    scope: typeof item.scope === 'string' ? item.scope : '.',
    caseInsensitive: item.caseInsensitive !== false,
    unicodeNormalize: item.unicodeNormalize !== false,
    sameStem: item.sameStem === true,
    invalidCharacters: typeof item.invalidCharacters === 'string'
      ? item.invalidCharacters
      : undefined,
    ignoreExtensions: optionalStringArray(
      item.ignoreExtensions,
      'checks.namingConflicts.ignoreExtensions',
    ),
  };
}

export function parseCatalogRules(input: unknown): CatalogRules {
  const root = asObject(input, '规则文件');
  if (root.version !== 1) {
    throw new RuleParseError('仅支持 version: 1 的规则文件。');
  }
  const checks = asObject(root.checks, 'checks');
  const missing = checks.missingPages === undefined
    ? undefined
    : asObject(checks.missingPages, 'checks.missingPages');
  const missingRules = missing?.rules === undefined
    ? []
    : missing.rules;
  if (!Array.isArray(missingRules)) {
    throw new RuleParseError('checks.missingPages.rules 必须是数组。');
  }
  const empty = checks.emptyDirectories === undefined
    ? undefined
    : asObject(checks.emptyDirectories, 'checks.emptyDirectories');
  const duplicates = checks.duplicates === undefined
    ? undefined
    : asObject(checks.duplicates, 'checks.duplicates');

  return {
    version: 1,
    name: typeof root.name === 'string' ? root.name : undefined,
    ignore: optionalStringArray(root.ignore, 'ignore') ?? [],
    checks: {
      missingPages: missing ? {
        enabled: missing.enabled !== false,
        rules: missingRules.map(parseMissingRule),
      } : { enabled: false, rules: [] },
      namingConflicts: checks.namingConflicts === undefined
        ? { enabled: false }
        : parseNaming(checks.namingConflicts),
      emptyDirectories: {
        enabled: empty?.enabled === true,
        ignore: optionalStringArray(empty?.ignore, 'checks.emptyDirectories.ignore'),
      },
      duplicates: {
        enabled: duplicates?.enabled === true,
        minSize: typeof duplicates?.minSize === 'number' ? duplicates.minSize : 1,
        extensions: optionalStringArray(duplicates?.extensions, 'checks.duplicates.extensions'),
      },
    },
  };
}
