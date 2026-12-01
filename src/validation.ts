import { matchesAny, matchesScope } from './glob.js';
import type {
  ArchiveDirectory,
  ArchiveFile,
  CatalogRules,
  CheckId,
  CheckStatus,
  Finding,
  MissingPagesRule,
  Severity,
} from './types.js';

export interface ValidationResult {
  findings: Finding[];
  checks: CheckStatus[];
  duplicateGroups: number;
  duplicateWastedBytes: number;
}

const CHECK_LABELS: Record<Exclude<CheckId, 'rule-error'>, string> = {
  'missing-pages': '缺页检查',
  'naming-conflict': '命名冲突',
  'empty-directory': '空目录',
  'duplicate-content': '重复内容',
};

interface CheckOutcome {
  check: Exclude<CheckId, 'rule-error'>;
  findings: Finding[];
  errors: string[];
  skipped?: boolean;
  skipMessage?: string;
}

interface ValidationOptions {
  emptyDirectoryDetection?: boolean;
}

let findingSequence = 0;

function makeFinding(
  check: CheckId,
  severity: Severity,
  title: string,
  message: string,
  paths: string[],
  details?: Finding['details'],
): Finding {
  findingSequence += 1;
  return {
    id: `finding-${findingSequence}`,
    check,
    severity,
    title,
    message,
    paths,
    ...(details ? { details } : {}),
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function extensionMatches(file: ArchiveFile, extensions?: string[]): boolean {
  if (!extensions?.length) return true;
  return extensions.some((extension) =>
    extension.replace(/^\./, '').toLowerCase() === file.extension,
  );
}

function normalizeScope(scope: string): string {
  return scope.replace(/^\.\//, '').replace(/\/$/, '');
}

function ruleAppliesToDirectory(file: ArchiveFile, rule: MissingPagesRule): boolean {
  const scope = normalizeScope(rule.directory);
  if (!scope || scope === '.') return true;
  if (scope.includes('*') || scope.includes('?')) return matchesScope(file.directory, scope);
  return file.directory === scope;
}

function groupRanges(values: number[]): number[][] {
  const sorted = [...new Set(values)].sort((a, b) => a - b);
  const ranges: number[][] = [];
  for (const value of sorted) {
    const current = ranges[ranges.length - 1];
    if (current && value === current[current.length - 1] + 1) current.push(value);
    else ranges.push([value]);
  }
  return ranges;
}

function hasCaptureGroup(source: string): boolean {
  let inCharacterClass = false;
  let escaped = false;
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (character === '\\') {
      escaped = true;
      continue;
    }
    if (character === '[') {
      inCharacterClass = true;
      continue;
    }
    if (character === ']') {
      inCharacterClass = false;
      continue;
    }
    if (inCharacterClass || character !== '(') continue;
    const next = source[index + 1];
    if (next !== '?') return true;
    if (source[index + 2] === '<' && !['=', '!'].includes(source[index + 3] ?? '')) return true;
  }
  return false;
}

function formatRanges(ranges: number[][]): string {
  return ranges
    .map((range) => range.length === 1 ? `${range[0]}` : `${range[0]}–${range[range.length - 1]}`)
    .join('、');
}

function checkMissingPages(
  files: ArchiveFile[],
  rules: CatalogRules,
): CheckOutcome {
  const findings: Finding[] = [];
  const errors: string[] = [];
  for (const rule of rules.checks.missingPages?.rules ?? []) {
    try {
      const pattern = new RegExp(rule.pattern, 'i');
      if (!hasCaptureGroup(pattern.source)) {
        throw new Error('pattern 必须包含表示页码的捕获组，例如 (\\d{3})。');
      }
      const extensions = rule.extensions?.length
        ? rule.extensions
        : Array.from(
          rule.pattern.matchAll(/\.([a-z0-9]+)/gi),
          (match) => match[1],
        );
      const sequences = new Set<number>();
      for (const file of files) {
        if (!extensionMatches(file, extensions)) continue;
        if (!ruleAppliesToDirectory(file, rule)) continue;
        const match = pattern.exec(file.name);
        if (!match) continue;
        const sequence = Number.parseInt(match[1] ?? '', 10);
        if (Number.isInteger(sequence)) sequences.add(sequence);
      }
      const missing: number[] = [];
      for (let page = rule.start; page <= rule.end; page += 1) {
        if (!sequences.has(page)) missing.push(page);
      }
      if (missing.length) {
        const ranges = groupRanges(missing);
        const directory = normalizeScope(rule.directory) || '.';
        findings.push(makeFinding(
          'missing-pages',
          'error',
          `缺页：第 ${formatRanges(ranges)} 页`,
          `规则「${rule.id}」要求 ${directory} 中第 ${rule.start}–${rule.end} 页连续，缺少 ${missing.length} 页。`,
          [directory],
          {
            ruleId: rule.id,
            directory,
            missingPages: missing,
            missingCount: missing.length,
            expectedStart: rule.start,
            expectedEnd: rule.end,
          },
        ));
      }
    } catch (error) {
      errors.push(`规则「${rule.id}」：${errorMessage(error)}`);
    }
  }
  return { check: 'missing-pages', findings, errors };
}

function normalizedName(file: ArchiveFile, config: NonNullable<CatalogRules['checks']['namingConflicts']>): string {
  let name = file.name.normalize(config.unicodeNormalize === false ? 'NFC' : 'NFKC');
  if (config.caseInsensitive !== false) name = name.toLocaleLowerCase('zh-CN');
  if (config.sameStem) {
    const dot = name.lastIndexOf('.');
    if (dot > 0) name = name.slice(0, dot);
  }
  return `${file.directory}/${name}`;
}

function checkNamingConflicts(
  files: ArchiveFile[],
  rules: CatalogRules,
): CheckOutcome {
  const config = rules.checks.namingConflicts;
  if (!config) return { check: 'naming-conflict', findings: [], errors: [] };
  const findings: Finding[] = [];
  const errors: string[] = [];
  try {
    const candidates = files.filter((file) =>
      matchesScope(file.directory, config.scope ?? '.')
      && !config.ignoreExtensions?.some(
        (extension) => extension.replace(/^\./, '').toLowerCase() === file.extension,
      ),
    );
    const groups = new Map<string, ArchiveFile[]>();
    for (const file of candidates) {
      const key = normalizedName(file, config);
      groups.set(key, [...(groups.get(key) ?? []), file]);
    }
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      findings.push(makeFinding(
        'naming-conflict',
        'error',
        `命名冲突：${group[0].name}`,
        `${group.length} 个文件的名称在大小写或 Unicode 规范化后相同。`,
        group.map((file) => file.path),
        {
          scope: config.scope ?? '.',
          normalizedKey: normalizedName(group[0], config),
          count: group.length,
        },
      ));
    }

    if (config.invalidCharacters) {
      const invalid = new Set(Array.from(config.invalidCharacters));
      for (const file of candidates) {
        const found = Array.from(new Set(Array.from(file.name).filter((char) => invalid.has(char))));
        if (!found.length) continue;
        findings.push(makeFinding(
          'naming-conflict',
          'warning',
          `文件名含保留字符：${file.name}`,
          `文件名包含 ${found.join(' ')}，可能影响跨平台归档。`,
          [file.path],
          { invalidCharacters: found },
        ));
      }
    }
  } catch (error) {
    errors.push(errorMessage(error));
  }
  return { check: 'naming-conflict', findings, errors };
}

function checkEmptyDirectories(
  directories: ArchiveDirectory[],
  rules: CatalogRules,
  options: ValidationOptions,
): CheckOutcome {
  const config = rules.checks.emptyDirectories;
  if (!config) return { check: 'empty-directory', findings: [], errors: [] };
  if (options.emptyDirectoryDetection === false) {
    return {
      check: 'empty-directory',
      findings: [],
      errors: [],
      skipped: true,
      skipMessage: '文件选择器模式无法读取空目录',
    };
  }
  const findings = directories
    .filter((directory) => directory.isEmpty && !matchesAny(directory.path, config.ignore))
    .map((directory) => makeFinding(
      'empty-directory',
      'warning',
      `空目录：${directory.path}`,
      '该目录内没有任何文件或子目录。',
      [directory.path],
      { directory: directory.path },
    ));
  return { check: 'empty-directory', findings, errors: [] };
}

function checkDuplicates(
  files: ArchiveFile[],
  rules: CatalogRules,
): CheckOutcome & { groups: number; wastedBytes: number } {
  const config = rules.checks.duplicates;
  if (!config) return {
    check: 'duplicate-content',
    findings: [],
    errors: [],
    groups: 0,
    wastedBytes: 0,
  };
  const findings: Finding[] = [];
  const groups = new Map<string, ArchiveFile[]>();
  for (const file of files) {
    if (file.hashError || !file.sha256) continue;
    if (file.size < (config.minSize ?? 1)) continue;
    if (!extensionMatches(file, config.extensions)) continue;
    const key = `${file.size}:${file.sha256}`;
    groups.set(key, [...(groups.get(key) ?? []), file]);
  }
  let duplicateGroups = 0;
  let wastedBytes = 0;
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    duplicateGroups += 1;
    const wasted = group[0].size * (group.length - 1);
    wastedBytes += wasted;
    findings.push(makeFinding(
      'duplicate-content',
      'warning',
      `重复内容：${group.length} 个文件`,
      `这些文件的 SHA-256 与大小完全相同，额外占用 ${wasted} 字节。`,
      group.map((file) => file.path),
      {
        sha256: group[0].sha256,
        size: group[0].size,
        count: group.length,
        wastedBytes: wasted,
      },
    ));
  }
  return {
    check: 'duplicate-content',
    findings,
    errors: [],
    groups: duplicateGroups,
    wastedBytes,
  };
}

function isEnabled(check: CheckOutcome['check'], rules: CatalogRules): boolean {
  if (check === 'missing-pages') return rules.checks.missingPages?.enabled === true;
  if (check === 'naming-conflict') return rules.checks.namingConflicts?.enabled === true;
  if (check === 'empty-directory') return rules.checks.emptyDirectories?.enabled === true;
  return rules.checks.duplicates?.enabled === true;
}

function toStatus(outcome: CheckOutcome, enabled: boolean): CheckStatus {
  const label = CHECK_LABELS[outcome.check];
  if (!enabled) {
    return { id: outcome.check, label, state: 'skipped', findingCount: 0, message: '规则未启用' };
  }
  if (outcome.errors.length) {
    return {
      id: outcome.check,
      label,
      state: 'error',
      findingCount: outcome.findings.length,
      message: outcome.errors.join('；'),
    };
  }
  if (outcome.skipped) {
    return {
      id: outcome.check,
      label,
      state: 'skipped',
      findingCount: 0,
      message: outcome.skipMessage ?? '当前环境不支持此检查',
    };
  }
  return {
    id: outcome.check,
    label,
    state: outcome.findings.length ? 'failed' : 'passed',
    findingCount: outcome.findings.length,
    message: outcome.findings.length ? `发现 ${outcome.findings.length} 项问题` : '未发现问题',
  };
}

export function validateArchive(
  files: ArchiveFile[],
  directories: ArchiveDirectory[],
  rules: CatalogRules,
  options: ValidationOptions = {},
): ValidationResult {
  findingSequence = 0;
  const visibleFiles = files.filter((file) => !matchesAny(file.path, rules.ignore));
  const findings: Finding[] = [];
  const checks: CheckStatus[] = [];

  const run = (
    check: CheckOutcome['check'],
    execute: () => CheckOutcome,
  ): void => {
    const enabled = isEnabled(check, rules);
    if (!enabled) {
      checks.push(toStatus({
        check,
        findings: [],
        errors: [],
      }, false));
      return;
    }
    try {
      const outcome = execute();
      findings.push(...outcome.findings);
      checks.push(toStatus(outcome, true));
      for (const message of outcome.errors) {
        findings.push(makeFinding(
          'rule-error',
          'error',
          `${CHECK_LABELS[check]}规则执行失败`,
          message,
          [],
          { failedCheck: check },
        ));
      }
    } catch (error) {
      const message = errorMessage(error);
      findings.push(makeFinding(
        'rule-error',
        'error',
        `${CHECK_LABELS[check]}执行失败`,
        message,
        [],
        { failedCheck: check },
      ));
      checks.push({
        id: check,
        label: CHECK_LABELS[check],
        state: 'error',
        findingCount: 0,
        message,
      });
    }
  };

  run('missing-pages', () => checkMissingPages(visibleFiles, rules));
  run('naming-conflict', () => checkNamingConflicts(visibleFiles, rules));
  run('empty-directory', () => checkEmptyDirectories(directories, rules, options));

  let duplicateResult = { groups: 0, wastedBytes: 0 };
  run('duplicate-content', () => {
    const outcome = checkDuplicates(visibleFiles, rules);
    duplicateResult = { groups: outcome.groups, wastedBytes: outcome.wastedBytes };
    return outcome;
  });

  return {
    findings,
    checks,
    duplicateGroups: duplicateResult.groups,
    duplicateWastedBytes: duplicateResult.wastedBytes,
  };
}
