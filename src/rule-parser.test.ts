import { describe, expect, it } from 'vitest';
import { parseCatalogRules, RuleParseError } from './rule-parser.js';

describe('parseCatalogRules', () => {
  it('normalizes a valid local rule file', () => {
    const parsed = parseCatalogRules({
      version: 1,
      name: '归档规则',
      ignore: ['**/.DS_Store'],
      checks: {
        missingPages: {
          enabled: true,
          rules: [{
            id: 'pages',
            directory: '卷',
            pattern: '^p(\\d+)\\.jpg$',
            start: 1,
            end: 3,
          }],
        },
        emptyDirectories: { enabled: true },
      },
    });
    expect(parsed.name).toBe('归档规则');
    expect(parsed.checks.missingPages?.rules[0].pattern).toBe('^p(\\d+)\\.jpg$');
    expect(parsed.checks.duplicates?.enabled).toBe(false);
  });

  it('rejects unsupported versions and malformed ranges', () => {
    expect(() => parseCatalogRules({ version: 2, checks: {} })).toThrow(RuleParseError);
    expect(() => parseCatalogRules({
      version: 1,
      checks: {
        missingPages: {
          rules: [{ id: 'bad', directory: 'x', pattern: 'x', start: 5, end: 2 }],
        },
      },
    })).toThrow('页码范围无效');
  });
});
